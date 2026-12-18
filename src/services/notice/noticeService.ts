import { Client, EmbedBuilder } from 'discord.js';
import dayjs from 'dayjs';
import { nexonClient } from '../../clients/nexon/nexonClient';
import { noticeRepository } from '../../repositories/noticeRepository';
import { guildRepository } from '../../repositories/guildRepository';

export type NoticeChannelAction = 'REGISTERED' | 'UNREGISTERED' | 'CHANGED';

export interface ToggleNoticeChannelResult
{
  action: NoticeChannelAction;
  channelId: string;
  previousChannelId?: string;
}

export class NoticeService
{
  // 공지 채널 지정 토글 및 변경 로직
  public async toggleNoticeChannel(
    discordGuildId: string,
    targetChannelId: string
  ): Promise<ToggleNoticeChannelResult>
  {
    const setting = await guildRepository.findDiscordGuildSetting(discordGuildId);
    const currentChannelId = setting?.broadcast_channel_id;

    // Case 1: 이미 해당 채널로 지정되어 있는 경우 -> 지정 해제 (null)
    if (currentChannelId === targetChannelId)
    {
      await guildRepository.updateBroadcastChannel(discordGuildId, null);
      return {
        action: 'UNREGISTERED',
        channelId: targetChannelId
      };
    }

    // Case 2: 기존에 다른 채널이 지정되어 있던 경우 -> 새 채널로 변경
    if (currentChannelId)
    {
      await guildRepository.updateBroadcastChannel(discordGuildId, targetChannelId);
      return {
        action: 'CHANGED',
        channelId: targetChannelId,
        previousChannelId: currentChannelId
      };
    }

    // Case 3: 지정된 채널이 없던 경우 -> 신규 지정
    await guildRepository.updateBroadcastChannel(discordGuildId, targetChannelId);
    return {
      action: 'REGISTERED',
      channelId: targetChannelId
    };
  }

  // 신규 공지사항 확인 및 디스코드 채널 전송
  public async checkAndBroadcastNewNotices(client: Client): Promise<void>
  {
    try
    {
      // 1. 넥슨 Open API 공지사항 목록 조회
      const noticeList = await nexonClient.getNoticeList();
      if (!noticeList || noticeList.length === 0)
      {
        return;
      }

      // 2. DB 이력과 비교하여 미발송된 신규 공지만 필터링
      const noticeIds = noticeList.map((item) => item.notice_id);
      const existingNoticeIds = await noticeRepository.findExistingNoticeIds(noticeIds);
      const newNotices = noticeList.filter((item) => !existingNoticeIds.has(item.notice_id));

      if (newNotices.length === 0)
      {
        return;
      }

      console.log(`[NoticeService] 신규 공지사항 ${newNotices.length}건이 발견되었습니다.`);

      // 3. 등록일자 기준 과거 -> 최신 순으로 정렬하여 순차 처리
      newNotices.sort((a, b) =>
      {
        return new Date(a.date).getTime() - new Date(b.date).getTime() || a.notice_id - b.notice_id;
      });

      // 4. 발송 대상 디스코드 채널 목록 조회
      const targetChannelIds = await guildRepository.getAllBroadcastChannelIds();

      // 5. 각 신규 공지 발송 및 DB 기록
      for (const notice of newNotices)
      {
        // 공지 상세 조회 (본문 내용 요약용)
        const detail = await nexonClient.getNoticeDetail(notice.notice_id);
        const embed = this.createNoticeEmbed(notice.title, notice.url, notice.date, detail?.contents);

        if (targetChannelIds.length > 0)
        {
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
              console.error(`[NoticeService] 공지 발송 실패 (채널 ID: ${channelId}):`, sendError);
            }
          }
        }

        // DB에 발송 이력 저장 (중복 발송 방지)
        const publishedDate = dayjs(notice.date).isValid()
          ? dayjs(notice.date).format('YYYY-MM-DD HH:mm:ss')
          : dayjs().format('YYYY-MM-DD HH:mm:ss');

        await noticeRepository.saveNoticeLog(
          notice.notice_id,
          'notice',
          notice.title,
          notice.url,
          publishedDate
        );

        console.log(`[NoticeService] 공지사항 '${notice.title}' (ID: ${notice.notice_id}) 발송 및 DB 기록 완료`);
      }
    }
    catch (error)
    {
      console.error('[NoticeService] 공지사항 확인 및 발송 중 오류 발생:', error);
    }
  }

  // 디스코드 공지 알림 임베드 생성
  private createNoticeEmbed(
    title: string,
    url: string,
    dateStr: string,
    rawContents?: string
  ): EmbedBuilder
  {
    const embed = new EmbedBuilder()
      .setTitle(`📢 [공지] ${title}`)
      .setURL(url)
      .setColor(0xF58220) // 메이플스토리 시그니처 오렌지
      .setFooter({ text: '메이플스토리 공식 공지사항 • Data based on NEXON Open API' });

    const publishedDate = dayjs(dateStr);
    if (publishedDate.isValid())
    {
      embed.setTimestamp(publishedDate.toDate());
    }

    if (rawContents)
    {
      const cleanText = rawContents
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&amp;/gi, '&')
        .replace(/\n\s*\n/g, '\n')
        .trim();

      if (cleanText)
      {
        const summary = cleanText.length > 250 ? `${cleanText.slice(0, 250)}...` : cleanText;
        embed.setDescription(summary);
      }
    }

    return embed;
  }
}

export const noticeService = new NoticeService();
