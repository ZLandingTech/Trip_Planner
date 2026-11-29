import { Button, Card, Form, Input, InputNumber, Layout, Typography } from 'antd';

const { Content } = Layout;

export default function HomePage() {
  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--paper)' }}>
      <Content style={{ width: '100%', maxWidth: 480, margin: '96px auto', padding: '0 24px' }}>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          AI 旅行规划助手
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          输入目的地和天数，生成一份可执行的行程。
        </Typography.Paragraph>
        <Card>
          <Form layout="vertical">
            <Form.Item label="目标城市" name="city">
              <Input placeholder="例如：北京" />
            </Form.Item>
            <Form.Item label="出游天数" name="days">
              <InputNumber min={1} max={30} style={{ width: '100%' }} placeholder="2" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block>
              生成行程
            </Button>
          </Form>
        </Card>
        <Typography.Paragraph type="secondary" style={{ marginTop: 16, fontSize: 12 }}>
          脚手架阶段：表单暂未接入后端。
        </Typography.Paragraph>
      </Content>
    </Layout>
  );
}
