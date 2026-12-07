package com.pavlent1yy.gradinator.service.parser;

import com.pavlent1yy.gradinator.config.StorageContext;
import com.pavlent1yy.gradinator.entity.ScheduleFile;
import com.pavlent1yy.gradinator.repository.ScheduleFileRepository;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ooxml.POIXMLException;
import org.apache.poi.openxml4j.exceptions.NotOfficeXmlFileException;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.net.ssl.SSLHandshakeException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Slf4j
@Service
@RequiredArgsConstructor
public class ExcelFileSyncService {

    @Value("${api.file-source-url}")
    private String sourceUrl;

    @Value("${api.file-download-timeout:10s}")
    private Duration downloadTimeout = Duration.ofSeconds(10);

    private final List<String> files = new ArrayList<>();

    private final StorageContext storageContext;
    private final ScheduleFileRepository fileRepository;
    private final ExcelLayoutScanner scanner;

    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    @PostConstruct
    private void fileUpload() {
        Path storageDir = storageContext.getStorageDir();

        try {
            files.clear();

            try (Stream<Path> stream = Files.list(storageDir)) {
                stream.filter(Files::isRegularFile)
                        .map(Path::getFileName)
                        .map(Path::toString)
                        .filter(name -> name.toLowerCase(Locale.ROOT).endsWith(".xlsx"))
                        .forEach(files::add);
            }

            log.debug("📊 Найдено файлов: {}", files);

        } catch (IOException e) {
            throw new RuntimeException("Не удалось загрузить список файлов из " + storageDir, e);
        }
    }

    // true, если хотя бы один файл реально обновился
    public boolean syncAll() {

        log.info("🔵 Синхронизация Excel файлов...");
        boolean anyChanged = false;
        List<String> tlsFailures = new ArrayList<>();

        for (String filename : files) {
            try {
                anyChanged |= syncOne(filename);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (SSLHandshakeException e) {
                tlsFailures.add(filename);
                log.debug("Ошибка TLS при загрузке {}: {}", filename, e.getMessage());
            } catch (Exception e) {
                log.error("⭕ Не удалось синхронизировать {}", filename, e);
            }
        }

        if (!tlsFailures.isEmpty()) {
            log.warn("Ошибка TLS при синхронизации Excel с {}. Оставлены локальные файлы: {}. "
                    + "Проверьте цепочку сертификатов и хранилище доверенных CA используемой Java.",
                    sourceUrl, tlsFailures);
        }
        return anyChanged;
    }

    private boolean syncOne(String filename) throws Exception {

        log.debug("🐜 Синхронизация файла {}", filename);
        ScheduleFile record = fileRepository
                .findByFilename(filename).orElseGet(() -> ScheduleFile.builder().filename(filename).build());
        Path target = storageContext.resolve(filename);
        String localHash = Files.exists(target) ? sha256(Files.readAllBytes(target)) : null;
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(sourceUrl + filename))
                .timeout(downloadTimeout);
        boolean conditional = localHash != null && localHash.equals(record.getHash()) && record.getEtag() != null;
        if (conditional) {
            request.header("If-None-Match", record.getEtag());
        }

        HttpResponse<byte[]> response;
        try {
            response = download(request.GET().build());
        } catch (SSLHandshakeException e) {
            throw e;
        } catch (IOException e) {
            log.warn("Не удалось скачать {} с {}: {}", filename, sourceUrl, e.toString());
            return false;
        }
        if (conditional && response.statusCode() == 304) return false;
        if (response.statusCode() != 200) {
            log.warn("Не удалось скачать {} с {}: HTTP {}", filename, sourceUrl, response.statusCode());
            return false;
        }
        byte[] content = response.body();

        String newHash = sha256(content);
        boolean changed = !newHash.equals(localHash);
        if (changed) {
            List<String> recoveredDays;
            try {
                recoveredDays = validateWorkbook(content);
            } catch (IOException | POIXMLException | NotOfficeXmlFileException e) {
                log.warn("Файл {} с {} отклонён, локальная копия сохранена: {}", filename, sourceUrl, e.getMessage());
                return false;
            }
            Path temporary = Files.createTempFile(target.getParent(), ".schedule-", ".tmp");
            try {
                Files.write(temporary, content);
                Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally {
                Files.deleteIfExists(temporary);
            }
            if (!recoveredDays.isEmpty()) {
                log.warn("В файле {} с {} восстановлены пустые заголовки дней: {}", filename, sourceUrl, recoveredDays);
            }
            record.setUpdatedAt(LocalDateTime.now());
            log.info("🔵 Файл {} обновлён, новый hash {}", filename, newHash);
        }

        record.setEtag(response.headers().firstValue("ETag").orElse(null));
        record.setSize((long) content.length);
        record.setHash(newHash);
        try {
            fileRepository.save(record);
        } catch (RuntimeException e) {
            log.error("⭕ Не удалось сохранить метаданные {}", filename, e);
        }
        return changed;
    }

    private HttpResponse<byte[]> download(HttpRequest request) throws IOException, InterruptedException {
        // On Java 17 the request timeout stops covering the response after headers arrive.
        // Bound the complete download so a stalled body cannot block every future heartbeat.
        var pending = client.sendAsync(request, HttpResponse.BodyHandlers.ofByteArray());
        try {
            return pending.get(downloadTimeout.toMillis(), TimeUnit.MILLISECONDS);
        } catch (TimeoutException e) {
            pending.cancel(true);
            throw new HttpTimeoutException("Превышено время загрузки Excel: " + downloadTimeout);
        } catch (InterruptedException e) {
            pending.cancel(true);
            throw e;
        } catch (ExecutionException e) {
            if (e.getCause() instanceof IOException cause) throw cause;
            if (e.getCause() instanceof RuntimeException cause) throw cause;
            throw new IOException("Не удалось загрузить Excel", e.getCause());
        }
    }

    private List<String> validateWorkbook(byte[] content) throws IOException {
        List<String> recoveredDays = new ArrayList<>();
        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(content))) {
            boolean hasGroups = false;
            for (var sheet : workbook) {
                var groups = scanner.scan(sheet, recoveredDays::add);
                if (groups.stream().anyMatch(group -> !scanner.hasCompleteWeek(group))) {
                    throw new IOException("В книге есть группы с неполным расписанием");
                }
                hasGroups |= !groups.isEmpty();
            }
            if (!hasGroups) throw new IOException("В книге нет расписания групп");
        }
        return recoveredDays;
    }

    private String sha256(byte[] content) throws Exception {

        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hash = digest.digest(content);
        
        StringBuilder hex = new StringBuilder();
        for (byte b : hash) {
            hex.append(String.format("%02x", b));
        }

        return hex.toString();
    }
}
