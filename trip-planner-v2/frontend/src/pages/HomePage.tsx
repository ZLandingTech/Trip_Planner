import { App, Button, Card, Form, Input, InputNumber, Layout, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useCreateTrip } from '../hooks/useTripJob';
import { getErrorMessage } from '../services/api';

const { Content } = Layout;

interface FormValues {
  city: string;
  days: number;
}

export default function HomePage() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const create = useCreateTrip();

  const onFinish = async (values: FormValues) => {
    try {
      const data = await create.mutateAsync(values);
      navigate(`/trips/${data.job_id}`);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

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
          <Form<FormValues> layout="vertical" initialValues={{ days: 2 }} onFinish={onFinish}>
            <Form.Item
              label="目标城市"
              name="city"
              rules={[{ required: true, message: '请输入目标城市' }]}
            >
              <Input placeholder="例如：北京" maxLength={30} />
            </Form.Item>
            <Form.Item
              label="出游天数"
              name="days"
              rules={[{ required: true, message: '请输入出游天数' }]}
            >
              <InputNumber min={1} max={30} style={{ width: '100%' }} placeholder="2" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={create.isPending}>
              生成行程
            </Button>
          </Form>
        </Card>
        <Typography.Paragraph type="secondary" style={{ marginTop: 16, fontSize: 12 }}>
          第一版只支持目标城市和天数。出发城市、旅行中调整后续版本再加。
        </Typography.Paragraph>
      </Content>
    </Layout>
  );
}
