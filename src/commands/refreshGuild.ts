import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder
} from 'discord.js';
import { Command } from './command.interface';
import { guildRepository } from '../repositories/guildRepository';
import { guildService } from '../services/guildService';

export const refreshGuildCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('길드갱신')
    .setDescription('현재 디스코드 서버에 연동된 메이플 길드의 인원 변동을 즉시 점검합니다. (관리자 전용)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),

  async execute(interaction: ChatInputCommandInteraction): Promise<void>
  {
    await interaction.deferReply({ ephemeral: true });

    if (!interaction.guildId)
    {
      await interaction.editReply({
        content: '이 명령어는 디스코드 서버 내에서만 사용할 수 있습니다.'
      });
      return;
    }

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild))
    {
      const noPermissionEmbed = new EmbedBuilder()
        .setTitle('⛔ 권한 부족')
        .setDescription('이 명령어를 실행하려면 서버 관리(`ManageGuild`) 권한이 필요합니다.')
        .setColor(0xE74C3C);

      await interaction.editReply({ embeds: [noPermissionEmbed] });
      return;
    }

    // 1. 해당 디스코드 서버의 길드 연동 여부 확인
    const setting = await guildRepository.findDiscordGuildSetting(interaction.guildId);
    if (!setting || !setting.oguild_id)
    {
      const noGuildEmbed = new EmbedBuilder()
        .setTitle('⚠️ 길드 미지정')
        .setDescription('이 서버에 지정된 메이플 길드가 없습니다.\n먼저 `/길드지정` 명령어로 관리할 길드를 지정해 주세요.')
        .setColor(0xF39C12);

      await interaction.editReply({ embeds: [noGuildEmbed] });
      return;
    }

    const mapleGuild = await guildRepository.findMapleGuildByOguid(setting.oguild_id);
    if (!mapleGuild)
    {
      await interaction.editReply({
        content: '연동된 메이플 길드 정보를 불러올 수 없습니다. 다시 `/길드지정`을 실행해 주세요.'
      });
      return;
    }

    // 2. 변동 검출 및 반영 실행
    const changeReport = await guildService.detectAndApplyMemberChanges(
      mapleGuild.oguild_id,
      mapleGuild.guild_name,
      mapleGuild.world_name
    );

    // 3. 결과에 따른 응답 처리
    if (!changeReport)
    {
      const noChangeEmbed = new EmbedBuilder()
        .setTitle('✅ 길드원 변동 없음')
        .setDescription(`**${mapleGuild.guild_name}** (${mapleGuild.world_name})\n현재 길드원 명부에 변동 사항이 없습니다. (총 ${mapleGuild.member_count}명)`)
        .setColor(0x2ECC71)
        .setTimestamp()
        .setFooter({ text: '메이플스토리 길드 관리 봇' });

      await interaction.editReply({ embeds: [noChangeEmbed] });
      return;
    }

    // 4. 변동 사항이 있는 경우 관리 채널에도 알림 발송
    const manageChannels = await guildRepository.getManageChannelsByOguildId(mapleGuild.oguild_id);
    if (manageChannels.length > 0)
    {
      const embed = new EmbedBuilder()
        .setTitle(`🔔 [길드원 변동] ${mapleGuild.guild_name} (${mapleGuild.world_name})`)
        .setColor(0x9B59B6)
        .setTimestamp()
        .setFooter({ text: '메이플스토리 길드 관리 봇 • Data based on NEXON Open API' });

      if (changeReport.joined.length > 0)
      {
        const joinList = changeReport.joined
          .map((m) => `• **${m.nickname}** (Lv.${m.level} ${m.characterClass ?? '미확인'})`)
          .join('\n');
        embed.addFields({
          name: `📥 신규 가입 (+${changeReport.joined.length}명)`,
          value: joinList,
          inline: false
        });
      }

      if (changeReport.left.length > 0)
      {
        const leaveList = changeReport.left
          .map((m) => `• **${m.nickname}**`)
          .join('\n');
        embed.addFields({
          name: `📤 길드 탈퇴 (-${changeReport.left.length}명)`,
          value: leaveList,
          inline: false
        });
      }

      if (changeReport.renamed.length > 0)
      {
        const renameList = changeReport.renamed
          .map((m) => `• **${m.oldNickname}** ➔ **${m.newNickname}**`)
          .join('\n');
        embed.addFields({
          name: `🔄 닉네임 변경 (${changeReport.renamed.length}명)`,
          value: renameList,
          inline: false
        });
      }

      for (const channelId of manageChannels)
      {
        try
        {
          const channel = await interaction.client.channels.fetch(channelId);
          if (channel && channel.isTextBased() && 'send' in channel)
          {
            await channel.send({ embeds: [embed] });
          }
        }
        catch (sendErr)
        {
          console.error(`[RefreshGuild] 관리 채널 알림 발송 실패 (${channelId}):`, sendErr);
        }
      }
    }

    // 커맨드 실행 관리자에게 요약 보고
    const summaryEmbed = new EmbedBuilder()
      .setTitle('🔄 길드원 변동 점검 완료')
      .setDescription(`**${mapleGuild.guild_name}** (${mapleGuild.world_name}) 변동 사항이 감지되어 DB 갱신 및 알림 발송을 완료했습니다.`)
      .setColor(0x00B4D8)
      .addFields(
        { name: '신규 가입', value: `${changeReport.joined.length}명`, inline: true },
        { name: '길드 탈퇴', value: `${changeReport.left.length}명`, inline: true },
        { name: '닉네임 변경', value: `${changeReport.renamed.length}명`, inline: true }
      )
      .setTimestamp()
      .setFooter({ text: '메이플스토리 길드 관리 봇' });

    await interaction.editReply({ embeds: [summaryEmbed] });
  }
};
