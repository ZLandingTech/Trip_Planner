import { App, Button, Card, Checkbox, DatePicker, Form, Input, Layout, Select, Typography } from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { useCreateTrip } from '../hooks/useTripJob';
import { getErrorMessage } from '../services/api';
import type { CreateTripPayload, Transportation } from '../types';

const { Content } = Layout;
const { RangePicker } = DatePicker;

const CATEGORY_OPTIONS = ['历史文化', '自然风光', '美食', '购物', '艺术', '休闲'];

interface FormValues {
  city: string;
  range: [Dayjs, Dayjs];
  transportation: Transportation;
  preferences: string[];
  free_text_input: string;
}

export default function HomePage() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const create = useCreateTrip();
  const [form] = Form.useForm<FormValues>();
  const range = Form.useWatch('range', form);
  const days = range?.[0] && range?.[1] ? range[1].diff(range[0], 'day') + 1 : null;

  const onFinish = async (values: FormValues) => {
    const [start, end] = values.range;
    const payload: CreateTripPayload = {
      city: values.city,
      start_date: start.format('YYYY-MM-DD'),
      end_date: end.format('YYYY-MM-DD'),
      transportation: values.transportation,
      preferences: values.preferences ?? [],
      free_text_input: values.free_text_input ?? '',
    };

    try {
      const data = await create.mutateAsync(payload);
      navigate(`/trips/${data.job_id}`);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--paper)' }}>
      <Content style={{ width: '100%', maxWidth: 680, margin: '64px auto', padding: '0 24px' }}>
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          AI 旅行规划助手
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          选择日期和偏好，生成一份可执行的行程。
        </Typography.Paragraph>

        <Card>
          <Form<FormValues>
            form={form}
            layout="vertical"
            initialValues={{ transportation: '公共交通', preferences: [] }}
            onFinish={onFinish}
          >
            <Form.Item
              label="目标城市"
              name="city"
              rules={[{ required: true, message: '请输入目标城市' }]}
            >
              <Input placeholder="例如：上海" maxLength={30} />
            </Form.Item>

            <Form.Item
              label="出行日期"
              name="range"
              rules={[
                { required: true, message: '请选择出行日期' },
                {
                  validator: (_, value: [Dayjs, Dayjs] | undefined) => {
                    if (!value?.[0] || !value?.[1]) {
                      return Promise.resolve();
                    }
                    const tripDays = value[1].diff(value[0], 'day') + 1;
                    if (tripDays > 30) {
                      return Promise.reject(new Error('行程不能超过 30 天'));
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <RangePicker
                style={{ width: '100%' }}
                format="YYYY-MM-DD"
                disabledDate={(current) => current.isBefore(dayjs().startOf('day'))}
              />
            </Form.Item>
            <Typography.Paragraph type="secondary" style={{ marginTop: -12, fontSize: 12 }}>
              {days ? `自动计算：${days} 天 · ${days - 1} 晚` : '选择日期后自动计算天数和夜数'}
            </Typography.Paragraph>

            <Form.Item label="交通方式" name="transportation">
              <Select
                options={[
                  { value: '公共交通', label: '公共交通' },
                  { value: '自驾', label: '自驾' },
                  { value: '步行', label: '步行' },
                  { value: '混合', label: '混合' },
                ]}
              />
            </Form.Item>

            <Form.Item label="景点分类（可多选，也可不选）" name="preferences">
              <Checkbox.Group options={CATEGORY_OPTIONS} />
            </Form.Item>

            <Form.Item label="额外要求" name="free_text_input">
              <Input.TextArea
                rows={3}
                maxLength={500}
                placeholder="例如：想去看升旗、需要无障碍设施、对海鲜过敏……"
              />
            </Form.Item>

            <Button type="primary" htmlType="submit" block loading={create.isPending}>
              生成行程
            </Button>
          </Form>
        </Card>
      </Content>
    </Layout>
  );
}
