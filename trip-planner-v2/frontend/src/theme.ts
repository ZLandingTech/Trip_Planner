import type { ThemeConfig } from 'antd';

export const theme: ThemeConfig = {
  token: {
    colorPrimary: '#176B5B',
    colorInfo: '#176B5B',
    colorSuccess: '#2F7D4F',
    colorWarning: '#A66A1E',
    colorError: '#B23A32',
    colorBgLayout: '#F4F6F3',
    colorBgContainer: '#FFFFFF',
    colorBorder: '#D3DAD5',
    colorText: '#1B2421',
    colorTextSecondary: '#66736D',
    borderRadius: 6,
    fontFamily:
      '-apple-system, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
    fontSize: 14,
    controlHeight: 40,
  },
  components: {
    Button: {
      primaryShadow: 'none',
      defaultShadow: 'none',
    },
    Card: {
      borderRadiusLG: 6,
    },
    Layout: {
      headerBg: '#FFFFFF',
      bodyBg: '#F4F6F3',
    },
  },
};

export const dayColors = ['#2E5E8C', '#B0602A'];
