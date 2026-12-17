import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { executeQuery } from '../database/connection';

export interface MapleNoticeLogEntity extends RowDataPacket
{
  notice_id: number;
  notice_type: string;
  title: string;
  url: string;
  published_at: Date;
  sent_at: Date;
}

export class NoticeRepository
{
  // 이미 발송된 notice_id 목록 조회 (중복 필터링용)
  public async findExistingNoticeIds(noticeIds: number[]): Promise<Set<number>>
  {
    if (noticeIds.length === 0)
    {
      return new Set();
    }

    const placeholders = noticeIds.map(() => '?').join(',');
    const sql = `SELECT notice_id FROM maple_notice_logs WHERE notice_id IN (${placeholders})`;
    const rows = await executeQuery<(RowDataPacket & { notice_id: number })[]>(sql, noticeIds);
    return new Set(rows.map((r) => Number(r.notice_id)));
  }

  // 발송된 공지사항 이력 저장
  public async saveNoticeLog(
    noticeId: number,
    noticeType: 'notice' | 'event',
    title: string,
    url: string,
    publishedAt: string | Date
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_notice_logs (
        notice_id, notice_type, title, url, published_at
      ) VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        url = VALUES(url)
    `;
    await executeQuery<ResultSetHeader>(sql, [
      noticeId,
      noticeType,
      title,
      url,
      publishedAt
    ]);
  }
}

export const noticeRepository = new NoticeRepository();
