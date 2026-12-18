import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { executeQuery } from '../database/connection';

export interface KoreanHolidayEntity extends RowDataPacket
{
  holiday_date: string;
  holiday_name: string;
  created_at: Date;
}

export class HolidayRepository
{
  // 특정 연도(year)의 공휴일 데이터가 DB에 이미 적재되어 있는지 확인
  public async hasHolidaysForYear(year: number): Promise<boolean>
  {
    const sql = 'SELECT 1 FROM korean_holidays WHERE YEAR(holiday_date) = ? LIMIT 1';
    const rows = await executeQuery<RowDataPacket[]>(sql, [year]);
    return rows.length > 0;
  }

  // 공휴일 목록 일괄 적재 (upsert)
  public async saveHolidays(holidays: { name: string; date: string }[]): Promise<void>
  {
    if (holidays.length === 0)
    {
      return;
    }

    const sql = `
      INSERT INTO korean_holidays (holiday_date, holiday_name)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE
        holiday_name = VALUES(holiday_name)
    `;

    for (const h of holidays)
    {
      await executeQuery<ResultSetHeader>(sql, [h.date, h.name]);
    }
  }

  // 특정 일자(YYYY-MM-DD)가 공휴일인지 확인
  public async isHoliday(dateStr: string): Promise<boolean>
  {
    const sql = 'SELECT 1 FROM korean_holidays WHERE holiday_date = ? LIMIT 1';
    const rows = await executeQuery<RowDataPacket[]>(sql, [dateStr]);
    return rows.length > 0;
  }

  // 특정 일자(YYYY-MM-DD)의 공휴일 명칭 조회
  public async getHolidayName(dateStr: string): Promise<string | null>
  {
    const sql = 'SELECT holiday_name FROM korean_holidays WHERE holiday_date = ? LIMIT 1';
    const rows = await executeQuery<(RowDataPacket & { holiday_name: string })[]>(sql, [dateStr]);
    return rows[0]?.holiday_name ?? null;
  }
}

export const holidayRepository = new HolidayRepository();
