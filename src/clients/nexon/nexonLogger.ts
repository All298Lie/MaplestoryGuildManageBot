import fs from 'fs/promises';
import path from 'path';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { AxiosError } from 'axios';

dayjs.extend(utc);
dayjs.extend(timezone);

export class NexonLogger
{
  private static readonly logDir = path.join(process.cwd(), 'logs');

  // Nexon Open API 에러를 logs/nexon-error-YYYY-MM-DD.log 파일에 안전하게 기록
  public static async logError(error: AxiosError | Error): Promise<void>
  {
    try
    {
      const now = dayjs().tz('Asia/Seoul');
      const today = now.format('YYYY-MM-DD');
      const timestamp = now.format('YYYY-MM-DD HH:mm:ss');
      const filePath = path.join(this.logDir, `nexon-error-${today}.log`);

      // logs 디렉터리 생성 (존재하지 않을 시 자동 생성)
      await fs.mkdir(this.logDir, { recursive: true });

      let logText = `[${timestamp} KST] [ERROR] Nexon Open API Request Failed\n`;

      if ('isAxiosError' in error && error.isAxiosError)
      {
        const axiosErr = error as AxiosError;
        const method = axiosErr.config?.method?.toUpperCase() ?? 'UNKNOWN';
        const url = axiosErr.config?.url ?? 'UNKNOWN';
        const params = axiosErr.config?.params ? JSON.stringify(axiosErr.config.params) : 'None';
        const status = axiosErr.response?.status ?? 'No Response';
        const statusText = axiosErr.response?.statusText ?? '';
        const responseData = axiosErr.response?.data
          ? JSON.stringify(axiosErr.response.data)
          : 'None';

        logText += `- Request  : ${method} ${url}\n`;
        logText += `- Params   : ${params}\n`;
        logText += `- Status   : ${status} ${statusText}\n`;
        logText += `- Message  : ${axiosErr.message}\n`;
        logText += `- Response : ${responseData}\n`;
      }
      else
      {
        logText += `- Message  : ${error.message}\n`;
        if (error.stack)
        {
          logText += `- Stack    : ${error.stack}\n`;
        }
      }

      logText += '--------------------------------------------------------------------------------\n';

      await fs.appendFile(filePath, logText, 'utf-8');
    }
    catch (loggingError)
    {
      console.error('[NexonLogger] 로그 파일 작성 중 오류 발생:', loggingError);
    }
  }
}
