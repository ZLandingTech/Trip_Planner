import { useState } from 'react';
import { Alert, App, Button, Card, Checkbox, Col, DatePicker, Form, Input, Row, Select, Typography } from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { useCreateTrip } from '../hooks/useTripJob';
import { getErrorMessage } from '../services/api';
import { clearActiveJob, getActiveJob, setActiveJob, type ActiveJob } from '../utils/activeJob';
import type { CreateTripPayload, DiningLevel, HotelLevel, Transportation } from '../types';

const { RangePicker } = DatePicker;

const CATEGORY_OPTIONS = ['历史文化', '自然风光', '美食', '购物', '艺术', '休闲'];
const HOTEL_LEVEL_OPTIONS: HotelLevel[] = ['经济型', '舒适型', '豪华', '民宿'];
const DINING_LEVEL_OPTIONS: DiningLevel[] = ['经济', '舒适', '高档'];

interface FormValues {
  city: string;
  range: [Dayjs, Dayjs];
  transportation: Transportation;
  preferences: string[];
  free_text_input: string;
  hotel_level: HotelLevel;
  dining_level: DiningLevel;
}

export default function HomePage() {
  const navigate = useNavigate();
  const { message } = App.useApp();
  const create = useCreateTrip();
  const [form] = Form.useForm<FormValues>();
  const [activeJob, setActiveJobState] = useState<ActiveJob | null>(() => getActiveJob());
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
      hotel_level: values.hotel_level,
      dining_level: values.dining_level,
    };

    try {
      const data = await create.mutateAsync(payload);
      setActiveJob({
        jobId: data.job_id,
        city: values.city,
        startDate: payload.start_date,
        endDate: payload.end_date,
        createdAt: Date.now(),
      });
      navigate(`/trips/${data.job_id}`);
    } catch (error) {
      message.error(getErrorMessage(error));
    }
  };

  return (
    <div className="home-page">
      <div className="home-inner">
        <Typography.Title level={2} style={{ marginBottom: 4 }}>
          规划一次旅行
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          选择日期和偏好，生成一份可执行的行程。
        </Typography.Paragraph>

        {activeJob && (
          <Alert
            type="info"
            showIcon
            closable
            message="有一个行程任务未查看"
            description={`${activeJob.city} · ${activeJob.startDate} 至 ${activeJob.endDate}。离开页面不会中断生成；继续查看或关闭提示后才能新建行程。`}
            action={
              <Button
                size="small"
                type="primary"
                onClick={() => navigate(`/trips/${activeJob.jobId}`)}
              >
                继续查看
              </Button>
            }
            onClose={() => {
              clearActiveJob();
              setActiveJobState(null);
            }}
            style={{ marginBottom: 16 }}
          />
        )}

        <Card>
          <Form<FormValues>
            form={form}
            layout="vertical"
            initialValues={{
              transportation: '公共交通',
              preferences: [],
              hotel_level: '经济型',
              dining_level: '经济',
            }}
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

            <Row gutter={12}>
              <Col span={12}>
                <Form.Item label="酒店档次" name="hotel_level">
                  <Select
                    options={HOTEL_LEVEL_OPTIONS.map((value) => ({ value, label: value }))}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item label="餐饮档次" name="dining_level">
                  <Select
                    options={DINING_LEVEL_OPTIONS.map((value) => ({ value, label: value }))}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item label="额外要求" name="free_text_input">
              <Input.TextArea
                rows={3}
                maxLength={500}
                placeholder="例如：想去看升旗、需要无障碍设施、对海鲜过敏……"
              />
            </Form.Item>

            <Button
              type="primary"
              htmlType="submit"
              block
              loading={create.isPending}
              disabled={Boolean(activeJob)}
            >
              生成行程
            </Button>
          </Form>
        </Card>
      </div>
    </div>
  );
}
