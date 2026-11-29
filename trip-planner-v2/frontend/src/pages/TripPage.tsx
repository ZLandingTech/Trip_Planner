import { useParams } from 'react-router-dom';
import { Card, Layout, Typography } from 'antd';

const { Content } = Layout;

export default function TripPage() {
  const { jobId } = useParams<{ jobId: string }>();

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--paper)' }}>
      <Content style={{ width: '100%', maxWidth: 1280, margin: '32px auto', padding: '0 24px' }}>
        <Typography.Title level={2}>行程任务</Typography.Title>
        <Card>
          <Typography.Paragraph>
            任务 ID：<Typography.Text code>{jobId}</Typography.Text>
          </Typography.Paragraph>
          <Typography.Paragraph type="secondary">
            脚手架阶段：生成中、地图、行程和预算将在后续 checkpoint 实现。
          </Typography.Paragraph>
        </Card>
      </Content>
    </Layout>
  );
}
