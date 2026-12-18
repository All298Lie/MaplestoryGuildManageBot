import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { Client, EmbedBuilder } from 'discord.js';
import { guildRepository } from '../repositories/guildRepository';
import { nexonClient } from '../clients/nexon/nexonClient';

dayjs.extend(utc);
dayjs.extend(timezone);

export interface GuildMemberChangeReport
{
  oguildId: string;
  guildName: string;
  worldName: string;
  renamed: { ocid: string; oldNickname: string; newNickname: string }[];
  joined: { ocid: string; nickname: string; level: number; characterClass: string | null }[];
  left: { ocid: string; nickname: string }[];
}

export interface DailyExpGrowth
{
  date: string;
  displayDate: string;
  level: number;
  expRate: number;
  gainedRate: number | null;
  levelDiff: number;
  isCreatedDay?: boolean;
  notExisted?: boolean;
}

export interface CharacterExpReport
{
  characterName: string;
  worldName: string;
  characterClass: string;
  currentLevel: number;
  currentExpRate: number;
  characterImage: string;
  dailyGrowths: DailyExpGrowth[];
  totalGainedRate: number;
  averageGainedRate: number;
}

export interface GuildSyncResult
{
  totalCount: number;
  syncedCount: number;
  failedCount: number;
  failedMembers: string[];
}

export interface SetupGuildResult
{
  success: boolean;
  message: string;
  guildInfo?: {
    oguildId: string;
    guildName: string;
    worldName: string;
    guildMasterName: string;
    guildLevel: number;
    totalMemberCount: number;
    syncedMemberCount: number;
    failedMemberCount: number;
    failedMembers: string[];
  };
}

export type GuildManageChannelAction = 'REGISTERED' | 'UNREGISTERED' | 'CHANGED';

export interface ToggleGuildManageChannelResult
{
  action: GuildManageChannelAction;
  channelId: string;
  previousChannelId?: string;
}

export class GuildService
{
  // 길드 관리 알림 채널 토글 및 변경 로직
  public async toggleGuildManageChannel(
    discordGuildId: string,
    targetChannelId: string
  ): Promise<ToggleGuildManageChannelResult>
  {
    const setting = await guildRepository.findDiscordGuildSetting(discordGuildId);
    const currentChannelId = setting?.guild_manage_channel_id;

    // Case 1: 이미 해당 채널로 지정되어 있는 경우 -> 지정 해제 (null)
    if (currentChannelId === targetChannelId)
    {
      await guildRepository.updateGuildManageChannel(discordGuildId, null);
      return {
        action: 'UNREGISTERED',
        channelId: targetChannelId
      };
    }

    // Case 2: 기존에 다른 채널이 지정되어 있던 경우 -> 새 채널로 변경
    if (currentChannelId)
    {
      await guildRepository.updateGuildManageChannel(discordGuildId, targetChannelId);
      return {
        action: 'CHANGED',
        channelId: targetChannelId,
        previousChannelId: currentChannelId
      };
    }

    // Case 3: 지정된 채널이 없던 경우 -> 신규 지정
    await guildRepository.updateGuildManageChannel(discordGuildId, targetChannelId);
    return {
      action: 'REGISTERED',
      channelId: targetChannelId
    };
  }

  // 디스코드 서버에 메이플 길드 연동 등록 및 초기 길드원 동기화
  public async setupAndSyncGuild(
    discordGuildId: string,
    guildName: string,
    worldName = '챌린저스1'
  ): Promise<SetupGuildResult>
  {
    // 1. 넥슨 API를 통한 길드 식별자(OGID) 조회
    const oguildId = await nexonClient.getGuildOgid(guildName, worldName);
    if (!oguildId)
    {
      return {
        success: false,
        message: `'${worldName}' 월드의 '${guildName}' 길드를 찾을 수 없거나 넥슨 API 점검 중입니다.`
      };
    }

    // 2. 넥슨 API 길드 기본 정보(마스터, 레벨, 길드원 목록 등) 조회
    const guildBasic = await nexonClient.getGuildBasic(oguildId);
    if (!guildBasic)
    {
      return {
        success: false,
        message: `'${guildName}' 길드의 상세 정보를 가져오는데 실패했습니다. 잠시 후 다시 시도해 주세요.`
      };
    }

    // 3. 메이플 길드 기본 정보 DB 저장/갱신
    await guildRepository.upsertMapleGuild(
      oguildId,
      guildBasic.guild_name,
      guildBasic.world_name,
      guildBasic.guild_master_name,
      guildBasic.guild_member_count
    );

    // 4. 디스코드 서버 설정에 길드 식별자 매핑
    await guildRepository.upsertDiscordGuildSetting(discordGuildId, oguildId);

    // 5. 초기 길드원 동기화 실행
    const syncResult = await this.syncGuildMembers(
      oguildId,
      guildBasic.guild_member ?? []
    );

    return {
      success: true,
      message: `'${guildBasic.world_name}' 월드의 '${guildBasic.guild_name}' 길드가 성공적으로 지정 및 동기화되었습니다.`,
      guildInfo: {
        oguildId,
        guildName: guildBasic.guild_name,
        worldName: guildBasic.world_name,
        guildMasterName: guildBasic.guild_master_name,
        guildLevel: guildBasic.guild_level,
        totalMemberCount: guildBasic.guild_member_count,
        syncedMemberCount: syncResult.syncedCount,
        failedMemberCount: syncResult.failedCount,
        failedMembers: syncResult.failedMembers
      }
    };
  }

  // 길드원 명부 일괄 동기화 (청크 기반 동시성 제어 및 경험치 히스토리 저장)
  public async syncGuildMembers(
    oguildId: string,
    memberNicknames: string[]
  ): Promise<GuildSyncResult>
  {
    const todayKst = dayjs().tz('Asia/Seoul').format('YYYY-MM-DD');
    const existingMemberOcids = new Set(await guildRepository.getMemberOcids(oguildId));
    const activeSyncedOcids = new Set<string>();

    const failedMembers: string[] = [];
    let syncedCount = 0;

    // API Rate Limit 방어를 위해 5명 단위 청크 병렬 처리
    const chunkSize = 5;
    for (let i = 0; i < memberNicknames.length; i += chunkSize)
    {
      const chunk = memberNicknames.slice(i, i + chunkSize);

      await Promise.all(
        chunk.map(async (nickname) =>
        {
          try
          {
            // 1. 캐릭터 OCID 조회
            const ocid = await nexonClient.getCharacterOcid(nickname);
            if (!ocid)
            {
              console.warn(`[GuildService] 캐릭터 OCID 조회 실패: ${nickname}`);
              failedMembers.push(nickname);
              return;
            }

            // 2. 캐릭터 기본 상세 정보 조회
            const charInfo = await nexonClient.getCharacterBasic(ocid);
            const level = charInfo?.character_level ?? 1;
            const characterClass = charInfo?.character_class ?? null;
            const exp = charInfo?.character_exp ?? 0;
            const expRateStr = charInfo?.character_exp_rate ?? '0';
            const expRate = Number.parseFloat(expRateStr.replace('%', '')) || 0;

            // 3. 캐릭터 마스터 테이블 저장
            await guildRepository.upsertCharacter(
              ocid,
              charInfo?.character_name ?? nickname,
              level,
              characterClass
            );

            // 4. 캐릭터 당일 경험치 히스토리 저장 (KST)
            await guildRepository.upsertCharacterExpHistory(
              ocid,
              todayKst,
              level,
              exp,
              expRate,
              false
            );

            // 5. 길드 소속 매핑 저장
            await guildRepository.addGuildMember(oguildId, ocid);
            activeSyncedOcids.add(ocid);
            syncedCount++;
          }
          catch (error)
          {
            console.error(`[GuildService] 길드원 동기화 실패 (${nickname}):`, error);
            failedMembers.push(nickname);
          }
        })
      );

      // 청크 간 50ms 미세 딜레이를 주어 API Rate Limit 안전 확보
      if (i + chunkSize < memberNicknames.length)
      {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }

    // 6. 기존 소속 멤버 중 현재 API 길드원 명단에서 누락된 유저 탈퇴 처리
    for (const oldOcid of existingMemberOcids)
    {
      if (!activeSyncedOcids.has(oldOcid))
      {
        await guildRepository.removeGuildMember(oguildId, oldOcid);
        await guildRepository.insertGuildMemberLog(
          oguildId,
          oldOcid,
          'LEAVE',
          null,
          '동기화 시 명부 제외'
        );
      }
    }

    return {
      totalCount: memberNicknames.length,
      syncedCount,
      failedCount: failedMembers.length,
      failedMembers
    };
  }

  // 매 시간 정시: 모든 등록 길드의 인원 변동 감지 및 알림 발송
  public async checkAndBroadcastMemberChanges(client: Client): Promise<void>
  {
    try
    {
      const trackedGuilds = await guildRepository.getAllTrackedGuilds();
      if (trackedGuilds.length === 0)
      {
        return;
      }

      console.log(`[GuildService] [정시 인원 점검] 추적 대상 ${trackedGuilds.length}개 길드 점검 시작`);

      for (const guild of trackedGuilds)
      {
        try
        {
          const changeReport = await this.detectAndApplyMemberChanges(
            guild.oguild_id,
            guild.guild_name,
            guild.world_name
          );

          if (!changeReport)
          {
            continue; // 변동 없음 (Fast-Path)
          }

          // 해당 길드를 관리하는 디스코드 채널 목록 조회
          const manageChannelIds = await guildRepository.getManageChannelsByOguildId(guild.oguild_id);
          if (manageChannelIds.length === 0)
          {
            continue;
          }

          const embed = this.createMemberChangeEmbed(changeReport);

          for (const channelId of manageChannelIds)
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
              console.error(`[GuildService] 길드 변동 알림 발송 실패 (채널 ID: ${channelId}):`, sendError);
            }
          }

          console.log(
            `[GuildService] 길드 '${guild.guild_name}' 변동 알림 발송 완료 (가입: ${changeReport.joined.length}, 탈퇴: ${changeReport.left.length}, 닉변: ${changeReport.renamed.length})`
          );
        }
        catch (guildError)
        {
          console.error(`[GuildService] 길드 점검 실패 (${guild.guild_name}):`, guildError);
        }
      }
    }
    catch (error)
    {
      console.error('[GuildService] 정시 인원 변동 점검 중 에러 발생:', error);
    }
  }

  // 사용자 최적화 알고리즘 기반 단일 길드 인원 변동 검출 및 DB 반영
  public async detectAndApplyMemberChanges(
    oguildId: string,
    guildName: string,
    worldName: string
  ): Promise<GuildMemberChangeReport | null>
  {
    // 1단계: 넥슨 API에서 최신 길드 기본 정보 1회 수신
    const guildBasic = await nexonClient.getGuildBasic(oguildId);
    if (!guildBasic || !guildBasic.guild_member)
    {
      return null;
    }

    const apiMemberNicknames = new Set(guildBasic.guild_member);
    const dbMembers = await guildRepository.getGuildMembersWithCharacters(oguildId);

    // 2단계: 양쪽 목록에서 동일한 닉네임 필터링 (Fast-Path)
    const dbNicknameSet = new Set(dbMembers.map((m) => m.character_nickname));

    // API에는 있으나 기존 DB에 없는 닉네임 (신규 가입 or 닉네임 변경 후)
    const newApiNames = guildBasic.guild_member.filter((nick) => !dbNicknameSet.has(nick));

    // DB에는 있었으나 API 명단에서 사라진 멤버 (탈퇴 or 닉네임 변경 전)
    const remainingDbMembers = new Map<string, { ocid: string; character_nickname: string }>();
    for (const member of dbMembers)
    {
      if (!apiMemberNicknames.has(member.character_nickname))
      {
        remainingDbMembers.set(member.ocid, member);
      }
    }

    // Fast-Path: 양쪽 모두 변동이 없으면 추가 API 호출 없이 즉시 종료
    if (newApiNames.length === 0 && remainingDbMembers.size === 0)
    {
      return null;
    }

    const renamed: { ocid: string; oldNickname: string; newNickname: string }[] = [];
    const joined: { ocid: string; nickname: string; level: number; characterClass: string | null }[] = [];
    const left: { ocid: string; nickname: string }[] = [];
    const todayKst = dayjs().tz('Asia/Seoul').format('YYYY-MM-DD');

    // 3단계: 신규 닉네임(New_API_Names)에 대해서만 최소한의 API 호출로 닉변 vs 가입 판별
    for (const newNick of newApiNames)
    {
      try
      {
        const ocid = await nexonClient.getCharacterOcid(newNick);
        if (!ocid)
        {
          console.warn(`[GuildService] 신규 닉네임 OCID 조회 실패: ${newNick}`);
          continue;
        }

        if (remainingDbMembers.has(ocid))
        {
          // Case A: 사라진 기존 멤버의 OCID와 일치 -> 닉네임 변경 (RENAME)
          const oldMember = remainingDbMembers.get(ocid)!;
          await guildRepository.updateCharacterNickname(ocid, newNick);
          await guildRepository.insertGuildMemberLog(
            oguildId,
            ocid,
            'RENAME',
            oldMember.character_nickname,
            newNick
          );

          renamed.push({
            ocid,
            oldNickname: oldMember.character_nickname,
            newNickname: newNick
          });

          // 탈퇴 후보 목록에서 제외
          remainingDbMembers.delete(ocid);
        }
        else
        {
          // Case B: 기존 길드원에 없던 새로운 OCID -> 신규 가입 (JOIN)
          const charInfo = await nexonClient.getCharacterBasic(ocid);
          const level = charInfo?.character_level ?? 1;
          const characterClass = charInfo?.character_class ?? null;
          const exp = charInfo?.character_exp ?? 0;
          const expRateStr = charInfo?.character_exp_rate ?? '0';
          const expRate = Number.parseFloat(expRateStr.replace('%', '')) || 0;

          await guildRepository.upsertCharacter(ocid, newNick, level, characterClass);
          await guildRepository.upsertCharacterExpHistory(ocid, todayKst, level, exp, expRate, false);
          await guildRepository.addGuildMember(oguildId, ocid);
          await guildRepository.insertGuildMemberLog(oguildId, ocid, 'JOIN', null, newNick);

          joined.push({
            ocid,
            nickname: newNick,
            level,
            characterClass
          });
        }
      }
      catch (err)
      {
        console.error(`[GuildService] 신규 닉네임 판별 실패 (${newNick}):`, err);
      }
    }

    // 4단계: 닉변 처리 후에도 remainingDbMembers에 남아 있는 인원은 탈퇴 (LEAVE) 확정
    for (const [ocid, member] of remainingDbMembers)
    {
      await guildRepository.removeGuildMember(oguildId, ocid);
      await guildRepository.insertGuildMemberLog(
        oguildId,
        ocid,
        'LEAVE',
        member.character_nickname,
        null
      );

      left.push({
        ocid,
        nickname: member.character_nickname
      });
    }

    // 길드 인원수 DB 갱신
    await guildRepository.upsertMapleGuild(
      oguildId,
      guildBasic.guild_name,
      guildBasic.world_name,
      guildBasic.guild_master_name,
      guildBasic.guild_member_count
    );

    if (renamed.length === 0 && joined.length === 0 && left.length === 0)
    {
      return null;
    }

    return {
      oguildId,
      guildName,
      worldName,
      renamed,
      joined,
      left
    };
  }

  // 길드원 변동 안내 임베드 생성
  private createMemberChangeEmbed(report: GuildMemberChangeReport): EmbedBuilder
  {
    let embedColor = 0x9B59B6; // 기본 보라색 (복합 변동)
    if (report.joined.length > 0 && report.left.length === 0 && report.renamed.length === 0)
    {
      embedColor = 0x2ECC71; // 가입만 있는 경우 초록색
    }
    else if (report.left.length > 0 && report.joined.length === 0 && report.renamed.length === 0)
    {
      embedColor = 0xE74C3C; // 탈퇴만 있는 경우 빨간색
    }
    else if (report.renamed.length > 0 && report.joined.length === 0 && report.left.length === 0)
    {
      embedColor = 0x00B4D8; // 닉변만 있는 경우 청록색
    }

    const embed = new EmbedBuilder()
      .setTitle(`🔔 [길드원 변동] ${report.guildName} (${report.worldName})`)
      .setColor(embedColor)
      .setTimestamp()
      .setFooter({ text: '메이플스토리 길드 관리 봇 • Data based on NEXON Open API' });

    if (report.joined.length > 0)
    {
      const joinList = report.joined
        .map((m) => `• **${m.nickname}** (Lv.${m.level} ${m.characterClass ?? '미확인'})`)
        .join('\n');
      embed.addFields({
        name: `📥 신규 가입 (+${report.joined.length}명)`,
        value: joinList,
        inline: false
      });
    }

    if (report.left.length > 0)
    {
      const leaveList = report.left
        .map((m) => `• **${m.nickname}**`)
        .join('\n');
      embed.addFields({
        name: `📤 길드 탈퇴 (-${report.left.length}명)`,
        value: leaveList,
        inline: false
      });
    }

    if (report.renamed.length > 0)
    {
      const renameList = report.renamed
        .map((m) => `• **${m.oldNickname}** ➔ **${m.newNickname}**`)
        .join('\n');
      embed.addFields({
        name: `🔄 닉네임 변경 (${report.renamed.length}명)`,
        value: renameList,
        inline: false
      });
    }

    return embed;
  }

  // 캐릭터 최근 7일간 경험치 히스토리 및 일일 성장량 산출
  public async getCharacterExpReport(nickname: string): Promise<CharacterExpReport | null>
  {
    // 1. 캐릭터 OCID 조회
    const ocid = await nexonClient.getCharacterOcid(nickname);
    if (!ocid)
    {
      return null;
    }

    // 2. 최신(오늘) 캐릭터 기본 정보 조회
    const latestChar = await nexonClient.getCharacterBasic(ocid);
    if (!latestChar)
    {
      return null;
    }

    const nowKst = dayjs().tz('Asia/Seoul');
    const isAfter2Am = nowKst.hour() >= 2;

    // D-7부터 D-0(오늘)까지 8개 날짜 생성 (인덱스 0이 D-7, 인덱스 7이 오늘)
    const targetDates: string[] = [];
    for (let i = 7; i >= 0; i--)
    {
      targetDates.push(nowKst.subtract(i, 'day').format('YYYY-MM-DD'));
    }

    const startDate = targetDates[0]!;
    const endDate = targetDates[7]!;

    const latestExpRate = Number.parseFloat((latestChar.character_exp_rate ?? '0').replace('%', '')) || 0;

    // 캐릭터 마스터 테이블 및 당일 경험치 히스토리 저장 (실시간 데이터이므로 is_confirmed = false)
    await guildRepository.upsertCharacter(
      ocid,
      latestChar.character_name,
      latestChar.character_level,
      latestChar.character_class
    );
    await guildRepository.upsertCharacterExpHistory(
      ocid,
      endDate,
      latestChar.character_level,
      latestChar.character_exp,
      latestExpRate,
      false
    );

    // 3. 기존 DB 캐시 일괄 조회
    const cachedRows = await guildRepository.getCharacterExpHistoryRange(ocid, startDate, endDate);
    const historyMap = new Map<string, { level: number; expRate: number; isConfirmed: boolean }>();

    for (const row of cachedRows)
    {
      historyMap.set(row.recorded_date, {
        level: row.level,
        expRate: Number(row.exp_rate),
        isConfirmed: Boolean(row.is_confirmed)
      });
    }

    // 오늘 데이터는 최신 API 데이터로 세팅
    historyMap.set(endDate, {
      level: latestChar.character_level,
      expRate: latestExpRate,
      isConfirmed: false
    });

    // 4. 과거 날짜들(D-7 ~ D-1) 중 미확정 데이터 또는 누락 데이터 API 보정
    for (let i = 0; i < 7; i++)
    {
      const dateStr = targetDates[i]!;
      const isYesterday = (i === 6);
      const cached = historyMap.get(dateStr);

      // API 호출이 필요한 조건:
      // 1) DB에 데이터가 없는 경우
      // 2) 어제(D-1)인데 02시 이후이고 아직 isConfirmed = false인 경우 (최종 확정 갱신 필요)
      const needFetch = !cached || (isYesterday && isAfter2Am && !cached.isConfirmed);

      if (needFetch)
      {
        try
        {
          const pastChar = await nexonClient.getCharacterBasic(ocid, dateStr);
          if (pastChar)
          {
            const rate = Number.parseFloat((pastChar.character_exp_rate ?? '0').replace('%', '')) || 0;
            const isConfirmed = isYesterday ? isAfter2Am : true;

            await guildRepository.upsertCharacterExpHistory(
              ocid,
              dateStr,
              pastChar.character_level,
              pastChar.character_exp,
              rate,
              isConfirmed
            );

            historyMap.set(dateStr, {
              level: pastChar.character_level,
              expRate: rate,
              isConfirmed
            });
          }
        }
        catch (fetchErr)
        {
          // 해당 일자에 캐릭터가 생성되지 않았거나 미존재하는 경우 무시 (null 상태 유지)
        }
      }
    }

    // 5. 최근 7일(오늘 ~ D-6) 일일 성장량 및 레벨업 반영 계산
    const dailyGrowths: DailyExpGrowth[] = [];
    let totalGained = 0;
    let validDaysCount = 0;

    for (let i = 1; i <= 7; i++)
    {
      const currDate = targetDates[i]!;
      const prevDate = targetDates[i - 1]!;
      const curr = historyMap.get(currDate);
      const prev = historyMap.get(prevDate);

      const daysAgo = 7 - i;
      const m = dayjs(currDate).format('MM/DD');
      let label = `${m} (${daysAgo}일전)`;
      if (daysAgo === 0)
      {
        label = `${m} (오늘)`;
      }
      else if (daysAgo === 1)
      {
        label = `${m} (어제)`;
      }

      if (!curr)
      {
        // 해당 일자에 캐릭터 데이터가 없음 (캐릭터 미존재)
        dailyGrowths.push({
          date: currDate,
          displayDate: label,
          level: 0,
          expRate: 0,
          gainedRate: null,
          levelDiff: 0,
          notExisted: true
        });
        continue;
      }

      if (!prev)
      {
        // 이전 일자에 데이터가 없음 (캐릭터 생성일 등)
        dailyGrowths.push({
          date: currDate,
          displayDate: label,
          level: curr.level,
          expRate: curr.expRate,
          gainedRate: null,
          levelDiff: 0,
          isCreatedDay: true
        });
        continue;
      }

      // 레벨업 차이를 반영한 획득 비율 계산 공식: (levelDiff * 100) + currExpRate - prevExpRate
      const levelDiff = curr.level - prev.level;
      let gained = 0;

      if (levelDiff === 0)
      {
        gained = curr.expRate - prev.expRate;
      }
      else if (levelDiff > 0)
      {
        gained = (levelDiff * 100) + curr.expRate - prev.expRate;
      }

      if (gained < 0)
      {
        gained = 0;
      }

      totalGained += gained;
      validDaysCount++;

      dailyGrowths.push({
        date: currDate,
        displayDate: label,
        level: curr.level,
        expRate: curr.expRate,
        gainedRate: gained,
        levelDiff
      });
    }

    const averageGained = validDaysCount > 0 ? totalGained / validDaysCount : 0;

    return {
      characterName: latestChar.character_name,
      worldName: latestChar.world_name,
      characterClass: latestChar.character_class ?? '미확인',
      currentLevel: latestChar.character_level,
      currentExpRate: latestExpRate,
      characterImage: latestChar.character_image,
      dailyGrowths,
      totalGainedRate: totalGained,
      averageGainedRate: averageGained
    };
  }

  // 30일 초과 만료 데이터(경험치 기록, 무소속 캐릭터) 정리 (넥슨 30일 TTL 정책 준수)
  public async purgeExpiredNexonData(): Promise<{ deletedExpCount: number; deletedCharCount: number }>
  {
    try
    {
      const cutoffDay = dayjs().tz('Asia/Seoul').subtract(30, 'day');
      const cutoffDate = cutoffDay.format('YYYY-MM-DD');
      const cutoffTimestamp = cutoffDay.format('YYYY-MM-DD HH:mm:ss');

      const deletedExpCount = await guildRepository.deleteOldExpHistory(cutoffDate);
      const deletedCharCount = await guildRepository.deleteOrphanCharacters(cutoffTimestamp);

      console.log(
        `[GuildService] [30일 데이터 보존 정책] 만료 데이터 정리 완료 (30일 초과 경험치: ${deletedExpCount}건, 30일 초과 무소속 캐릭터: ${deletedCharCount}건 삭제)`
      );

      return { deletedExpCount, deletedCharCount };
    }
    catch (error)
    {
      console.error('[GuildService] 만료 데이터 정리 중 오류 발생:', error);
      throw error;
    }
  }

  // 등록된 모든 메이플 길드원 전체 재동기화 (주 1회 최신화, 넥슨 30일 갱신 의무 준수)
  public async resyncAllTrackedGuildMembers(): Promise<void>
  {
    try
    {
      const trackedGuilds = await guildRepository.getAllTrackedGuilds();
      if (trackedGuilds.length === 0)
      {
        console.log('[GuildService] [주간 동기화] 등록된 추적 길드가 없습니다.');
        return;
      }

      console.log(`[GuildService] [주간 동기화] 총 ${trackedGuilds.length}개 길드 정기 재동기화 시작`);

      for (const guild of trackedGuilds)
      {
        try
        {
          const guildBasic = await nexonClient.getGuildBasic(guild.oguild_id);
          if (!guildBasic || !guildBasic.guild_member)
          {
            console.warn(`[GuildService] [주간 동기화] 길드 정보 조회 실패: ${guild.guild_name}`);
            continue;
          }

          // 길드 기본 정보 최신화
          await guildRepository.upsertMapleGuild(
            guild.oguild_id,
            guildBasic.guild_name,
            guildBasic.world_name,
            guildBasic.guild_master_name,
            guildBasic.guild_member_count
          );

          // 소속 길드원 전체 상세 정보 및 당일 경험치 최신화
          const syncResult = await this.syncGuildMembers(guild.oguild_id, guildBasic.guild_member);
          console.log(
            `[GuildService] [주간 동기화] '${guild.guild_name}' 동기화 완료 (성공: ${syncResult.syncedCount}, 실패: ${syncResult.failedCount})`
          );
        }
        catch (guildErr)
        {
          console.error(`[GuildService] [주간 동기화] 길드 '${guild.guild_name}' 동기화 중 오류:`, guildErr);
        }
      }

      console.log('[GuildService] [주간 동기화] 모든 길드 정기 재동기화 완료');
    }
    catch (error)
    {
      console.error('[GuildService] 주간 길드원 정기 재동기화 중 오류 발생:', error);
    }
  }
}

export const guildService = new GuildService();
