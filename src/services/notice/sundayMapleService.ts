import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { Client, EmbedBuilder } from 'discord.js';
import { nexonClient } from '../../clients/nexon/nexonClient';
import { hudyClient } from '../../clients/hudy/hudyClient';
import { holidayRepository } from '../../repositories/holidayRepository';
import { noticeRepository } from '../../repositories/noticeRepository';
import { guildRepository } from '../../repositories/guildRepository';

dayjs.extend(utc);
dayjs.extend(timezone);

export class SundayMapleService
{
  // 공휴일 DB 적재 보장 (연 1회만 Hudy API 호출)
  public async ensureHolidaysLoaded(year?: number): Promise<void>
  {
    const targetYear = year ?? dayjs().tz('Asia/Seoul').year();
    const hasHolidays = await holidayRepository.hasHolidaysForYear(targetYear);

    if (!hasHolidays)
    {
      console.log(`[SundayMapleService] ${targetYear}년도 공휴일 데이터가 없어 Hudy API를 호출합니다...`);
      const holidays = await hudyClient.getHolidays(targetYear);
      await holidayRepository.saveHolidays(holidays);
      console.log(`[SundayMapleService] ${targetYear}년도 공휴일 ${holidays.length}건 DB 적재 완료`);
    }
  }

  // 이번 주 썬데이 메이플 발송 예정일 계산 (금요일 기준 공휴일 역추적: 금 ➔ 목 ➔ 수)
  public async calculateExpectedNoticeDate(): Promise<string>
  {
    await this.ensureHolidaysLoaded();

    const nowKst = dayjs().tz('Asia/Seoul');
    // 이번 주 일요일(썬데이 메이플 진행일) 구하기
    const dayOfWeek = nowKst.day(); // 0: 일요일, 1: 월요일, ... 6: 토요일
    const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
    const thisSunday = nowKst.add(daysUntilSunday, 'day');

    // 썬데이 메이플 공지 기본 요일: 일요일 2일 전(금요일)
    let candidate = thisSunday.subtract(2, 'day');

    // 금요일이 공휴일이면 목요일, 목요일도 공휴일이면 수요일 순으로 평일을 찾을 때까지 역추적
    while (await holidayRepository.isHoliday(candidate.format('YYYY-MM-DD')))
    {
      console.log(`[SundayMapleService] ${candidate.format('YYYY-MM-DD')}일은 공휴일이므로 하루 앞당깁니다.`);
      candidate = candidate.subtract(1, 'day');
    }

    return candidate.format('YYYY-MM-DD');
  }

  // 이번 주에 이미 썬데이 메이플 공지가 발송되었는지 DB 확인
  public async isSundayMapleBroadcastedThisWeek(): Promise<boolean>
  {
    const nowKst = dayjs().tz('Asia/Seoul');
    const dayOfWeek = nowKst.day();
    const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
    const thisSunday = nowKst.add(daysUntilSunday, 'day');

    // 이번 주 시작일(월요일 00:00:00 KST)
    const startOfWeekStr = thisSunday.subtract(6, 'day').format('YYYY-MM-DD 00:00:00');
    return noticeRepository.hasSundayMapleNoticeThisWeek(startOfWeekStr);
  }

  // 썬데이 메이플 스마트 폴링 확인 및 디스코드 전송
  public async checkAndBroadcastSundayMaple(client: Client): Promise<void>
  {
    try
    {
      // 1. 주간 DB 가드: 이번 주에 이미 발송했다면 즉시 차단 (추가 API 호출 0건)
      const alreadyBroadcasted = await this.isSundayMapleBroadcastedThisWeek();
      if (alreadyBroadcasted)
      {
        return;
      }

      const nowKst = dayjs().tz('Asia/Seoul');
      const todayStr = nowKst.format('YYYY-MM-DD');
      const expectedDateStr = await this.calculateExpectedNoticeDate();

      // 오늘이 발송 예정일 이전이라면 아직 공지 시점이 아니므로 리턴
      if (todayStr < expectedDateStr)
      {
        return;
      }

      // 2. 넥슨 진행 중인 이벤트 목록 조회
      const eventList = await nexonClient.getEventList();
      if (eventList.length === 0)
      {
        return;
      }

      // 3. '썬데이 메이플' 타이틀 필터링 (공백 제거 후 매칭)
      const sundayEvent = eventList.find((event) =>
      {
        const normalizedTitle = event.title.replace(/\s+/g, '');
        return normalizedTitle.includes('썬데이메이플');
      });

      if (!sundayEvent)
      {
        return; // 아직 공지가 등록되지 않음 (다음 폴링 대기)
      }

      console.log(`[SundayMapleService] 썬데이 메이플 공지 감지! (ID: ${sundayEvent.notice_id}, Title: ${sundayEvent.title})`);

      // 4. 이벤트 상세 내용 조회 및 이미지 URL 파싱
      const detail = await nexonClient.getEventDetail(sundayEvent.notice_id);
      const imageUrl = this.extractImageUrlFromContents(detail?.contents);

      // 5. 공지 전송 대상 디스코드 채널 목록 조회
      const targetChannelIds = await guildRepository.getAllBroadcastChannelIds();
      if (targetChannelIds.length > 0)
      {
        const embed = this.createSundayMapleEmbed(
          sundayEvent.title,
          detail?.url ?? sundayEvent.url,
          imageUrl,
          detail?.date ?? sundayEvent.date
        );

        for (const channelId of targetChannelIds)
        {
          try
          {
            const channel = await client.channels.fetch(channelId);
            if (channel && channel.isTextBased() && 'send' in channel)
            {
              await channel.send({ embeds: [embed] });
            }
          }
          catch (sendError)
          {
            console.error(`[SundayMapleService] 디스코드 전송 실패 (채널 ID: ${channelId}):`, sendError);
          }
        }
      }

      // 6. DB에 발송 이력 기록하여 이번 주 중복 발송 영구 차단
      const publishedAt = detail?.date ?? sundayEvent.date ?? dayjs().format('YYYY-MM-DD HH:mm:ss');
      await noticeRepository.saveNoticeLog(
        sundayEvent.notice_id,
        'event',
        sundayEvent.title,
        detail?.url ?? sundayEvent.url,
        publishedAt
      );

      console.log(`[SundayMapleService] 썬데이 메이플 공지 발송 및 DB 기록 완료 (${sundayEvent.title})`);
    }
    catch (error)
    {
      console.error('[SundayMapleService] 썬데이 메이플 확인 및 발송 중 에러 발생:', error);
    }
  }

  // 이벤트 본문 HTML에서 이미지 태그 src 추출
  private extractImageUrlFromContents(contents?: string): string | null
  {
    if (!contents)
    {
      return null;
    }

    const imgRegex = /<img[^>]+src=["'](https?:\/\/[^"']+)["']/i;
    const match = contents.match(imgRegex);
    return match ? match[1] ?? null : null;
  }

  // 썬데이 메이플 전용 디스코드 임베드 생성
  private createSundayMapleEmbed(
    title: string,
    url: string,
    imageUrl: string | null,
    dateStr: string
  ): EmbedBuilder
  {
    const embed = new EmbedBuilder()
      .setTitle(`🎁 [썬데이 메이플] ${title}`)
      .setURL(url)
      .setColor(0xF58220) // 메이플 시그니처 오렌지
      .setFooter({ text: '메이플스토리 공식 이벤트 • Nexon Open API' });

    const publishedDate = dayjs(dateStr);
    if (publishedDate.isValid())
    {
      embed.setTimestamp(publishedDate.toDate());
    }

    if (imageUrl)
    {
      embed.setImage(imageUrl);
    }

    return embed;
  }
}

export const sundayMapleService = new SundayMapleService();
