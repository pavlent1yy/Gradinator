import { joinList } from '../lib/schedule';

type Props = {
  rooms?: string[] | null;
  teachers?: string[] | null;
  week?: boolean;
};

export default function LessonMeta({ rooms, teachers, week = false }: Props) {
  const names = teachers?.map(name => name.trim()).filter(name => name && name.toLowerCase() !== 'в предмете');
  const locations = rooms?.map(room => room.trim()).filter(Boolean) ?? [];
  const isRemote = (room: string) => room.toUpperCase() === 'ДОТ';
  const hasRemote = locations.some(isRemote);
  const ordinaryRooms = locations.filter(room => !isRemote(room));

  return (
    <div className={week ? 'week-pair-meta' : 'meta-row-lesson'}>
      {(ordinaryRooms.length > 0 || !hasRemote) && <span className="room mono">{joinList(ordinaryRooms)}</span>}
      {hasRemote && <span className="room room--remote mono">ДОТ</span>}
      {!!names?.length && <span className={week ? 'week-pair-teacher' : 'teachers'}>{joinList(names)}</span>}
    </div>
  );
}
