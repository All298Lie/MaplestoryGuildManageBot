import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { executeQuery } from '../database/connection';

export interface MapleGuildEntity extends RowDataPacket
{
  oguild_id: string;
  guild_name: string;
  world_name: string;
  guild_master_name: string;
  member_count: number;
  last_updated_date: Date;
}

export interface MapleCharacterEntity extends RowDataPacket
{
  ocid: string;
  character_nickname: string;
  level: number;
  character_class: string | null;
  last_updated_date: Date;
}

export interface DiscordGuildSettingEntity extends RowDataPacket
{
  guild_id: string;
  oguild_id: string | null;
  broadcast_channel_id: string | null;
  guild_manage_channel_id: string | null;
  updated_at: Date;
}

export class GuildRepository
{
  // 디스코드 서버 설정 조회
  public async findDiscordGuildSetting(discordGuildId: string): Promise<DiscordGuildSettingEntity | null>
  {
    const sql = 'SELECT * FROM discord_guilds WHERE guild_id = ? LIMIT 1';
    const rows = await executeQuery<DiscordGuildSettingEntity[]>(sql, [discordGuildId]);
    return rows[0] ?? null;
  }

  // 공지 알림이 설정된 모든 디스코드 채널 ID 목록 조회
  public async getAllBroadcastChannelIds(): Promise<string[]>
  {
    const sql = `
      SELECT DISTINCT broadcast_channel_id 
      FROM discord_guilds 
      WHERE broadcast_channel_id IS NOT NULL AND broadcast_channel_id != ''
    `;
    const rows = await executeQuery<(RowDataPacket & { broadcast_channel_id: string })[]>(sql);
    return rows.map((r) => r.broadcast_channel_id);
  }

  // 디스코드 서버 설정 등록 또는 갱신
  public async upsertDiscordGuildSetting(
    discordGuildId: string,
    oguildId: string | null,
    broadcastChannelId: string | null = null,
    guildManageChannelId: string | null = null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO discord_guilds (
        guild_id, oguild_id, broadcast_channel_id, guild_manage_channel_id
      ) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        oguild_id = COALESCE(VALUES(oguild_id), oguild_id),
        broadcast_channel_id = COALESCE(VALUES(broadcast_channel_id), broadcast_channel_id),
        guild_manage_channel_id = COALESCE(VALUES(guild_manage_channel_id), guild_manage_channel_id),
        updated_at = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      discordGuildId,
      oguildId,
      broadcastChannelId,
      guildManageChannelId
    ]);
  }

  // 디스코드 서버의 공지 채널(broadcast_channel_id) 지정 또는 해제(null)
  public async updateBroadcastChannel(
    discordGuildId: string,
    broadcastChannelId: string | null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO discord_guilds (guild_id, broadcast_channel_id)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE
        broadcast_channel_id = VALUES(broadcast_channel_id),
        updated_at = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [discordGuildId, broadcastChannelId]);
  }

  // 디스코드 서버의 길드 관리(가입/탈퇴/닉변) 알림 채널(guild_manage_channel_id) 지정 또는 해제(null)
  public async updateGuildManageChannel(
    discordGuildId: string,
    guildManageChannelId: string | null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO discord_guilds (guild_id, guild_manage_channel_id)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE
        guild_manage_channel_id = VALUES(guild_manage_channel_id),
        updated_at = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [discordGuildId, guildManageChannelId]);
  }

  // 메이플 길드 기본 정보 저장 또는 갱신
  public async upsertMapleGuild(
    oguildId: string,
    guildName: string,
    worldName: string,
    guildMasterName: string,
    memberCount: number
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_guilds (
        oguild_id, guild_name, world_name, guild_master_name, member_count
      ) VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        guild_name = VALUES(guild_name),
        world_name = VALUES(world_name),
        guild_master_name = VALUES(guild_master_name),
        member_count = VALUES(member_count),
        last_updated_date = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      oguildId,
      guildName,
      worldName,
      guildMasterName,
      memberCount
    ]);
  }

  // 길드 소속 캐릭터 OCID 목록 조회
  public async getMemberOcids(oguildId: string): Promise<string[]>
  {
    const sql = 'SELECT ocid FROM maple_guild_members WHERE oguild_id = ?';
    const rows = await executeQuery<(RowDataPacket & { ocid: string })[]>(sql, [oguildId]);
    return rows.map((r) => r.ocid);
  }

  // 캐릭터 기본 정보 저장 또는 갱신
  public async upsertCharacter(
    ocid: string,
    characterNickname: string,
    level: number,
    characterClass: string | null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_characters (
        ocid, character_nickname, level, character_class
      ) VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        character_nickname = VALUES(character_nickname),
        level = VALUES(level),
        character_class = COALESCE(VALUES(character_class), character_class),
        last_updated_date = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      ocid,
      characterNickname,
      level,
      characterClass
    ]);
  }

  // 메이플 길드 기본 정보 조회
  public async findMapleGuildByOguid(oguildId: string): Promise<MapleGuildEntity | null>
  {
    const sql = 'SELECT * FROM maple_guilds WHERE oguild_id = ? LIMIT 1';
    const rows = await executeQuery<MapleGuildEntity[]>(sql, [oguildId]);
    return rows[0] ?? null;
  }

  // 길드원 소속 매핑 등록
  public async addGuildMember(oguildId: string, ocid: string): Promise<void>
  {
    const sql = `
      INSERT INTO maple_guild_members (oguild_id, ocid)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE
        oguild_id = VALUES(oguild_id)
    `;
    await executeQuery<ResultSetHeader>(sql, [oguildId, ocid]);
  }

  // 길드원 소속 매핑 제거
  public async removeGuildMember(oguildId: string, ocid: string): Promise<void>
  {
    const sql = 'DELETE FROM maple_guild_members WHERE oguild_id = ? AND ocid = ?';
    await executeQuery<ResultSetHeader>(sql, [oguildId, ocid]);
  }

  // 캐릭터 일자별 경험치 히스토리 등록 또는 갱신
  public async upsertCharacterExpHistory(
    ocid: string,
    recordedDate: string,
    level: number,
    exp: number,
    expRate: number,
    isConfirmed = false
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_character_exp_history (
        ocid, recorded_date, level, exp, exp_rate, is_confirmed
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        level = VALUES(level),
        exp = VALUES(exp),
        exp_rate = VALUES(exp_rate),
        is_confirmed = VALUES(is_confirmed),
        last_updated_date = CURRENT_TIMESTAMP
    `;
    await executeQuery<ResultSetHeader>(sql, [
      ocid,
      recordedDate,
      level,
      exp,
      expRate,
      isConfirmed
    ]);
  }

  // 길드원 변동 히스토리 로그 기록
  public async insertGuildMemberLog(
    oguildId: string,
    ocid: string,
    eventType: 'JOIN' | 'LEAVE' | 'RENAME',
    beforeValue: string | null = null,
    afterValue: string | null = null
  ): Promise<void>
  {
    const sql = `
      INSERT INTO maple_guild_member_logs (
        oguild_id, ocid, event_type, before_value, after_value
      ) VALUES (?, ?, ?, ?, ?)
    `;
    await executeQuery<ResultSetHeader>(sql, [
      oguildId,
      ocid,
      eventType,
      beforeValue,
      afterValue
    ]);
  }

  // 길드 소속 캐릭터 상세 목록 조회 (OCID, 닉네임, 레벨, 직업)
  public async getGuildMembersWithCharacters(
    oguildId: string
  ): Promise<{ ocid: string; character_nickname: string; level: number; character_class: string | null }[]>
  {
    const sql = `
      SELECT 
        m.ocid,
        c.character_nickname,
        c.level,
        c.character_class
      FROM maple_guild_members m
      INNER JOIN maple_characters c ON m.ocid = c.ocid
      WHERE m.oguild_id = ?
    `;
    return executeQuery<
      (RowDataPacket & {
        ocid: string;
        character_nickname: string;
        level: number;
        character_class: string | null;
      })[]
    >(sql, [oguildId]);
  }

  // 디스코드 서버에 추적 등록된 모든 메이플 길드 목록 조회 (중복 제거)
  public async getAllTrackedGuilds(): Promise<{ oguild_id: string; guild_name: string; world_name: string }[]>
  {
    const sql = `
      SELECT DISTINCT 
        g.oguild_id, 
        g.guild_name, 
        g.world_name 
      FROM discord_guilds d
      INNER JOIN maple_guilds g ON d.oguild_id = g.oguild_id
      WHERE d.oguild_id IS NOT NULL
    `;
    return executeQuery<
      (RowDataPacket & {
        oguild_id: string;
        guild_name: string;
        world_name: string;
      })[]
    >(sql);
  }

  // 특정 메이플 길드(oguild_id)를 관리하는 디스코드 서버들의 길드 관리 채널 ID 목록 조회
  public async getManageChannelsByOguildId(oguildId: string): Promise<string[]>
  {
    const sql = `
      SELECT DISTINCT guild_manage_channel_id
      FROM discord_guilds
      WHERE oguild_id = ?
        AND guild_manage_channel_id IS NOT NULL
        AND guild_manage_channel_id != ''
    `;
    const rows = await executeQuery<(RowDataPacket & { guild_manage_channel_id: string })[]>(sql, [oguildId]);
    return rows.map((r) => r.guild_manage_channel_id);
  }

  // 캐릭터 닉네임 변경 갱신
  public async updateCharacterNickname(ocid: string, newNickname: string): Promise<void>
  {
    const sql = `
      UPDATE maple_characters 
      SET character_nickname = ?, last_updated_date = CURRENT_TIMESTAMP
      WHERE ocid = ?
    `;
    await executeQuery<ResultSetHeader>(sql, [newNickname, ocid]);
  }

  // 특정 캐릭터의 일자별 경험치 히스토리 범위 조회
  public async getCharacterExpHistoryRange(
    ocid: string,
    startDate: string,
    endDate: string
  ): Promise<(RowDataPacket & {
    ocid: string;
    recorded_date: string;
    level: number;
    exp: number;
    exp_rate: number;
    is_confirmed: number;
  })[]>
  {
    const sql = `
      SELECT 
        ocid,
        DATE_FORMAT(recorded_date, '%Y-%m-%d') as recorded_date,
        level,
        exp,
        exp_rate,
        is_confirmed
      FROM maple_character_exp_history
      WHERE ocid = ? 
        AND recorded_date BETWEEN ? AND ?
      ORDER BY recorded_date ASC
    `;
    return executeQuery<
      (RowDataPacket & {
        ocid: string;
        recorded_date: string;
        level: number;
        exp: number;
        exp_rate: number;
        is_confirmed: number;
      })[]
    >(sql, [ocid, startDate, endDate]);
  }

  // 30일 초과 과거 경험치 히스토리 데이터 삭제 (넥슨 30일 TTL 정책 준수)
  public async deleteOldExpHistory(cutoffDate: string): Promise<number>
  {
    const sql = 'DELETE FROM maple_character_exp_history WHERE recorded_date < ?';
    const result = await executeQuery<ResultSetHeader>(sql, [cutoffDate]);
    return result.affectedRows;
  }

  // 어떤 길드에도 소속되어 있지 않고 30일 이상 경과한 유령 캐릭터 데이터 영구 파기 (넥슨 30일 TTL 정책 준수)
  public async deleteOrphanCharacters(cutoffTimestamp: string): Promise<number>
  {
    const sql = `
      DELETE FROM maple_characters 
      WHERE ocid NOT IN (SELECT ocid FROM maple_guild_members)
        AND last_updated_date < ?
    `;
    const result = await executeQuery<ResultSetHeader>(sql, [cutoffTimestamp]);
    return result.affectedRows;
  }
}

export const guildRepository = new GuildRepository();
