import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { executeQuery } from '../database/connection';

dayjs.extend(utc);
dayjs.extend(timezone);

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
    // MariaDB DATETIME 형식('YYYY-MM-DD HH:mm:ss')으로 안전하게 변환
    const formattedPublishedAt = dayjs(publishedAt).isValid()
      ? dayjs(publishedAt).tz('Asia/Seoul').format('YYYY-MM-DD HH:mm:ss')
      : dayjs().tz('Asia/Seoul').format('YYYY-MM-DD HH:mm:ss');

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
      formattedPublishedAt
    ]);
  }

  // 이번 주(startOfWeekDateStr 기준) 동안 썬데이 메이플 이벤트 발송 이력이 있는지 확인
  public async hasSundayMapleNoticeThisWeek(startOfWeekDateStr: string): Promise<boolean>
  {
    const sql = `
      SELECT 1 
      FROM maple_notice_logs 
      WHERE notice_type = 'event' 
        AND REPLACE(title, ' ', '') LIKE '%썬데이메이플%'
        AND published_at >= ?
      LIMIT 1
    `;
    const rows = await executeQuery<RowDataPacket[]>(sql, [startOfWeekDateStr]);
    return rows.length > 0;
  }
}

export const noticeRepository = new NoticeRepository();
