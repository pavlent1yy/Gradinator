package com.pavlent1yy.gradinator.service.parser;

import com.pavlent1yy.gradinator.config.StorageContext;
import com.pavlent1yy.gradinator.entity.ScheduleFile;
import com.pavlent1yy.gradinator.repository.ScheduleFileRepository;
import com.pavlent1yy.gradinator.support.SheetBuilder;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.util.ReflectionTestUtils;

import javax.net.ssl.SSLHandshakeException;
import java.net.http.HttpClient;
import java.net.InetSocketAddress;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;

@ExtendWith(OutputCaptureExtension.class)
class ExcelFileSyncServiceTest {

    @TempDir
    Path storageDir;

    private final ScheduleFileRepository fileRepository = mock(ScheduleFileRepository.class);
    private final HttpClient client = mock(HttpClient.class);
    private ExcelFileSyncService service;

    @BeforeEach
    void setUp() throws Exception {
        Files.writeString(storageDir.resolve("oit.xlsx"), "old");
        Files.createDirectory(storageDir.resolve("subdir"));

        StorageContext storage = new StorageContext();
        ReflectionTestUtils.setField(storage, "storageDirPath", storageDir.toString());
        storage.init();

        service = new ExcelFileSyncService(storage, fileRepository, new ExcelLayoutScanner());
        ReflectionTestUtils.setField(service, "sourceUrl", "https://college.test/rasp/");
        ReflectionTestUtils.setField(service, "client", client);
        ReflectionTestUtils.invokeMethod(service, "fileUpload");

        when(fileRepository.findByFilename(any())).thenReturn(Optional.empty());
    }

    @SuppressWarnings("unchecked")
    private void get(int status, String etag, byte[] body) throws Exception {
        HttpResponse<byte[]> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(status);
        when(response.headers()).thenReturn(HttpHeaders.of(Map.of("ETag", List.of(etag)), (a, b) -> true));
        when(response.body()).thenReturn(body);
        doReturn(CompletableFuture.completedFuture(response)).when(client)
                .sendAsync(argThat(r -> r != null && r.method().equals("GET")), any());
    }

    private byte[] workbook() throws Exception {
        return Files.readAllBytes(new SheetBuilder().fullWeek("ИС1-12", "История")
                .writeTo(storageDir.resolve("candidate")));
    }

    private ScheduleFile lastSaved() {
        ArgumentCaptor<ScheduleFile> captor = ArgumentCaptor.forClass(ScheduleFile.class);
        verify(fileRepository).save(captor.capture());
        return captor.getValue();
    }

    private static String sha256(byte[] content) throws Exception {
        byte[] hash = java.security.MessageDigest.getInstance("SHA-256").digest(content);
        return java.util.HexFormat.of().formatHex(hash);
    }

    @Test
    void groupsTlsFailuresAndContinuesWithOtherFiles(CapturedOutput output) throws Exception {
        Files.writeString(storageDir.resolve("oar.xlsx"), "previous OAR");
        Files.writeString(storageDir.resolve("ort.xlsx"), "previous ORT");
        ReflectionTestUtils.invokeMethod(service, "fileUpload");
        byte[] content = workbook();
        get(200, "\"e1\"", content);
        doReturn(CompletableFuture.failedFuture(new SSLHandshakeException("PKIX path building failed")))
                .when(client).sendAsync(
                argThat(r -> r != null && !r.uri().getPath().endsWith("/oit.xlsx")), any());

        assertThat(service.syncAll()).isTrue();

        assertThat(Files.readString(storageDir.resolve("oar.xlsx"))).isEqualTo("previous OAR");
        assertThat(Files.readString(storageDir.resolve("ort.xlsx"))).isEqualTo("previous ORT");
        assertThat(Files.readAllBytes(storageDir.resolve("oit.xlsx"))).isEqualTo(content);
        assertThat(lastSaved().getFilename()).isEqualTo("oit.xlsx");
        assertThat(output.getAll()).containsOnlyOnce("Ошибка TLS при синхронизации Excel");
    }

    @Test
    void downloadsChangedWorkbookAndStoresMetadata() throws Exception {
        byte[] content = workbook();
        get(200, "\"e1\"", content);

        assertThat(service.syncAll()).isTrue();

        assertThat(Files.readAllBytes(storageDir.resolve("oit.xlsx"))).isEqualTo(content);
        ScheduleFile saved = lastSaved();
        assertThat(saved.getFilename()).isEqualTo("oit.xlsx");
        assertThat(saved.getEtag()).isEqualTo("\"e1\"");
        assertThat(saved.getSize()).isEqualTo((long) content.length);
        assertThat(saved.getHash()).isEqualTo(sha256(content));
        assertThat(saved.getUpdatedAt()).isNotNull();

        ArgumentCaptor<HttpRequest> requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(client).sendAsync(requests.capture(), any());
        assertThat(requests.getValue().uri().toString()).isEqualTo("https://college.test/rasp/oit.xlsx");
    }

    @Test
    void usesEtagOnlyWhenLocalFileMatchesStoredHash() throws Exception {
        byte[] local = Files.readAllBytes(storageDir.resolve("oit.xlsx"));
        ScheduleFile known = ScheduleFile.builder().id(1L).filename("oit.xlsx")
                .etag("\"e1\"").hash(sha256(local)).build();
        when(fileRepository.findByFilename("oit.xlsx")).thenReturn(Optional.of(known));
        get(304, "\"e1\"", new byte[0]);

        assertThat(service.syncAll()).isFalse();

        verify(client).sendAsync(argThat(r -> r.headers().firstValue("If-None-Match").orElse("").equals("\"e1\"")), any());
        verify(fileRepository, never()).save(any());
    }

    @Test
    void repairsLocalFileEvenIfDownloadedHashMatchesStoredHash() throws Exception {
        byte[] content = workbook();
        ScheduleFile known = ScheduleFile.builder().id(1L).filename("oit.xlsx")
                .etag("\"e1\"").hash(sha256(content)).build();
        when(fileRepository.findByFilename("oit.xlsx")).thenReturn(Optional.of(known));
        get(200, "\"e1\"", content);

        assertThat(service.syncAll()).isTrue();

        verify(client).sendAsync(argThat(r -> r.headers().firstValue("If-None-Match").isEmpty()), any());
        assertThat(Files.readAllBytes(storageDir.resolve("oit.xlsx"))).isEqualTo(content);
    }

    @Test
    void sameContentUnderNewEtagOnlyUpdatesMetadata() throws Exception {
        byte[] content = workbook();
        Files.write(storageDir.resolve("oit.xlsx"), content);
        get(200, "\"e2\"", content);

        assertThat(service.syncAll()).isFalse();
        assertThat(lastSaved().getEtag()).isEqualTo("\"e2\"");
        assertThat(lastSaved().getUpdatedAt()).isNull();
    }

    @Test
    void keepsLocalWorkbookWhenServerReturnsHtmlAsSuccess(CapturedOutput output) throws Exception {
        get(200, "\"e1\"", "<html>Maintenance</html>".getBytes(StandardCharsets.UTF_8));

        assertThat(service.syncAll()).isFalse();

        verify(fileRepository, never()).save(any());
        assertThat(Files.readString(storageDir.resolve("oit.xlsx"))).isEqualTo("old");
        assertThat(output.getAll()).containsPattern("(?m)^.*WARN.*Файл oit\\.xlsx.*отклонён");
    }

    @Test
    void httpErrorIsLoggedAsWarning(CapturedOutput output) throws Exception {
        get(500, "\"e1\"", new byte[0]);

        assertThat(service.syncAll()).isFalse();

        verify(fileRepository, never()).save(any());
        assertThat(Files.readString(storageDir.resolve("oit.xlsx"))).isEqualTo("old");
        assertThat(output.getAll()).containsPattern("(?m)^.*WARN.*Не удалось скачать oit\\.xlsx.*HTTP 500");
    }

    @Test
    void cancelsStalledDownloadAndContinuesToTheNextFile() throws Exception {
        Files.writeString(storageDir.resolve("other.xlsx"), "old");
        ReflectionTestUtils.invokeMethod(service, "fileUpload");
        ReflectionTestUtils.setField(service, "downloadTimeout", Duration.ofMillis(50));
        CompletableFuture<HttpResponse<byte[]>> stalled = new CompletableFuture<>();
        HttpResponse<byte[]> failure = mock(HttpResponse.class);
        when(failure.statusCode()).thenReturn(503);
        doReturn(stalled, CompletableFuture.completedFuture(failure)).when(client).sendAsync(any(), any());

        assertThat(service.syncAll()).isFalse();

        assertThat(stalled.isCancelled()).isTrue();
        verify(client, times(2)).sendAsync(any(), any());
        verify(fileRepository, never()).save(any());
        assertThat(Files.readString(storageDir.resolve("oit.xlsx"))).isEqualTo("old");
        assertThat(Files.readString(storageDir.resolve("other.xlsx"))).isEqualTo("old");
    }

    @Test
    void interruptedDownloadIsCancelledAndStopsTheBatch() throws Exception {
        CompletableFuture<HttpResponse<byte[]>> stalled = new CompletableFuture<>();
        doReturn(stalled).when(client).sendAsync(any(), any());
        Thread.currentThread().interrupt();
        try {
            assertThat(service.syncAll()).isFalse();
            assertThat(Thread.currentThread().isInterrupted()).isTrue();
            assertThat(stalled.isCancelled()).isTrue();
            verify(fileRepository, never()).save(any());
        } finally {
            Thread.interrupted();
        }
    }

    @Test
    void timesOutWhenServerSendsHeadersButNeverFinishesTheBody() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        CountDownLatch headersSent = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        server.createContext("/oit.xlsx", exchange -> {
            try {
                exchange.sendResponseHeaders(200, 100);
                exchange.getResponseBody().write(1);
                exchange.getResponseBody().flush();
                headersSent.countDown();
                release.await(5, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                exchange.close();
            }
        });
        server.start();
        try {
            ReflectionTestUtils.setField(service, "client", HttpClient.newHttpClient());
            ReflectionTestUtils.setField(service, "sourceUrl", "http://127.0.0.1:" + server.getAddress().getPort() + "/");
            ReflectionTestUtils.setField(service, "downloadTimeout", Duration.ofSeconds(1));
            long started = System.nanoTime();

            assertThat(service.syncAll()).isFalse();

            assertThat(headersSent.getCount()).isZero();
            assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofSeconds(3));
            assertThat(Files.readString(storageDir.resolve("oit.xlsx"))).isEqualTo("old");
            verify(fileRepository, never()).save(any());
        } finally {
            release.countDown();
            server.stop(0);
        }
    }

    @Test
    void onlyXlsxFilesAreSynced() throws Exception {
        Files.writeString(storageDir.resolve("ignore.txt"), "ignore");
        ReflectionTestUtils.invokeMethod(service, "fileUpload");
        get(500, "\"e1\"", new byte[0]);

        service.syncAll();

        verify(fileRepository).findByFilename("oit.xlsx");
        verify(fileRepository, never()).findByFilename("subdir");
        verify(fileRepository, never()).findByFilename("ignore.txt");
    }

    @Test
    void failsOnMissingStorageDir() {
        StorageContext storage = mock(StorageContext.class);
        when(storage.getStorageDir()).thenReturn(storageDir.resolve("missing"));
        ExcelFileSyncService broken = new ExcelFileSyncService(storage, fileRepository, new ExcelLayoutScanner());

        assertThatThrownBy(() -> ReflectionTestUtils.invokeMethod(broken, "fileUpload"))
                .hasMessageContaining("Не удалось загрузить список файлов");
    }
}
