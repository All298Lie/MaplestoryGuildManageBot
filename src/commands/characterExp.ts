import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  EmbedBuilder
} from 'discord.js';
import { Command } from './command.interface';
import { guildService } from '../services/guildService';

export const characterExpCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('경험치')
    .setDescription('메이플스토리 캐릭터의 최근 7일간 경험치 성장량 및 추이를 조회합니다.')
    .setDMPermission(false)
    .addStringOption((option) =>
      option
        .setName('닉네임')
        .setDescription('조회할 메이플스토리 캐릭터 닉네임')
        .setRequired(true)
    ),

  async execute(interaction: ChatInputCommandInteraction): Promise<void>
  {
    // 누구나 볼 수 있는 공개 임베드로 deferReply 호출
    await interaction.deferReply({ ephemeral: false });

    const nickname = interaction.options.getString('닉네임', true).trim();

    // 1. 캐릭터 경험치 히스토리 리포트 조회
    const report = await guildService.getCharacterExpReport(nickname);

    if (!report)
    {
      const notFoundEmbed = new EmbedBuilder()
        .setTitle('⚠️ 캐릭터를 찾을 수 없습니다')
        .setDescription(`'${nickname}' 캐릭터를 찾을 수 없거나 넥슨 API 점검 중입니다.\n닉네임을 다시 한번 확인해 주세요.`)
        .setColor(0xE74C3C)
        .setTimestamp()
        .setFooter({ text: '메이플스토리 길드 관리 봇' });

      await interaction.editReply({ embeds: [notFoundEmbed] });
      return;
    }

    // 2. 디스코드 임베드 UI 구성
    const embed = new EmbedBuilder()
      .setTitle(`🍁 [${report.worldName}] ${report.characterName}님의 최근 7일 경험치 추이`)
      .setDescription(
        `직업: **${report.characterClass}** | 현재: **Lv.${report.currentLevel}** (${report.currentExpRate.toFixed(3)}%)`
      )
      .setColor(0x00B4D8)
      .setTimestamp()
      .setFooter({ text: '메이플스토리 길드 관리 봇 • Data based on NEXON Open API' });

    // 캐릭터 아바타 투명 배경 PNG를 썸네일로 배치
    if (report.characterImage)
    {
      embed.setThumbnail(report.characterImage);
    }

    // 3. 일자별 성장 기록 텍스트 포맷팅 (최신순: 오늘 ➔ 6일전)
    const reversedGrowths = [...report.dailyGrowths].reverse();
    const growthLines = reversedGrowths.map((d) =>
    {
      if (d.notExisted)
      {
        return `• **${d.displayDate}** : -`;
      }

      if (d.isCreatedDay)
      {
        return `• **${d.displayDate}** : Lv.${d.level} (${d.expRate.toFixed(3)}%) | *(생성일)*`;
      }

      let badge = '';
      if (d.levelDiff === 1)
      {
        badge = ' (🆙 +1 Lv)';
      }
      else if (d.levelDiff > 1)
      {
        badge = ` (🔥 +${d.levelDiff} Lv)`;
      }

      const gainedText = d.gainedRate !== null ? `+${d.gainedRate.toFixed(3)}%` : '-';
      return `• **${d.displayDate}** : Lv.${d.level} (${d.expRate.toFixed(3)}%) | **${gainedText}**${badge}`;
    });

    embed.addFields(
      {
        name: '📊 최근 7일간 일자별 성장 기록',
        value: growthLines.join('\n'),
        inline: false
      },
      {
        name: '📈 7일간 총 획득률',
        value: `**+${report.totalGainedRate.toFixed(3)}%** (일평균 약 +${report.averageGainedRate.toFixed(3)}%)`,
        inline: false
      }
    );

    await interaction.editReply({ embeds: [embed] });
  }
};
