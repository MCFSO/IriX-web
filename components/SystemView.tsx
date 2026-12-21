'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  List,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import { ReloadOutlined, SyncOutlined } from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import LogPanel from '@/components/LogPanel';
import ActionAuditPanel from '@/components/ActionAuditPanel';
import { callIrix } from '@/lib/irix/browser';
import { formatBytes, formatTimestamp, formatUptime } from '@/lib/format';
import type {
  IrixDefenseStatus,
  IrixJavaRuntimes,
  IrixLoad,
  IrixMode,
  IrixPairStatus,
  IrixTimeServer,
  IrixTimeStatus,
} from '@/lib/irix/types';

const { Text, Paragraph } = Typography;

type Props = {
  mode?: IrixMode | null;
  load?: IrixLoad | null;
  time?: IrixTimeStatus | null;
  defense?: IrixDefenseStatus | null;
  pair?: IrixPairStatus | null;
  java?: IrixJavaRuntimes | null;
  auditLog: string;
  errors: string[];
};

const qualityColor: Record<string, string> = {
  synced: 'success',
  holdover: 'warning',
  unlocked: 'error',
};

export default function SystemView({ mode, load, time, defense, pair, java, auditLog, errors }: Props) {
  const router = useRouter();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [busy, setBusy] = useState<string | null>(null);
  const [banForm] = Form.useForm<{ type: 'ip' | 'ua'; value: string; minutes?: number; reason?: string }>();
  const [javaMajor, setJavaMajor] = useState<number>(21);
  const [javaJob, setJavaJob] = useState<{ open: boolean; status?: string; percent?: number; message?: string }>({
    open: false,
  });
  const [pairCode, setPairCode] = useState<{ open: boolean; code?: string; expiresAt?: number }>({
    open: false,
  });

  const run = async (
    key: string,
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
      query?: Record<string, string | number | undefined>;
      body?: unknown;
      success: string;
    },
  ) => {
    setBusy(key);
    try {
      const result = await callIrix(path, {
        method: options.method,
        query: options.query,
        body: options.body,
      });
      message.success(options.success);
      router.refresh();
      return result;
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const serverColumns: TableProps<IrixTimeServer>['columns'] = [
    { title: '服务器', dataIndex: 'name' },
    {
      title: '地址',
      dataIndex: 'address',
      render: (value?: string) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value || '—'}</span>
      ),
    },
    { title: '协议', dataIndex: 'protocol', width: 100 },
    {
      title: '偏差 (ms)',
      dataIndex: 'offsetMillis',
      width: 110,
      align: 'right',
      render: (value?: number) => <span className="tnum">{value?.toFixed(2) ?? '—'}</span>,
    },
    {
      title: 'RTT (ms)',
      dataIndex: 'rttMillis',
      width: 100,
      align: 'right',
      render: (value?: number) => <span className="tnum">{value?.toFixed(1) ?? '—'}</span>,
    },
    {
      title: '成功 / 失败',
      key: 'counts',
      width: 120,
      align: 'right',
      render: (_: unknown, record) => (
        <span className="tnum">
          {record.successes ?? 0} / {record.failures ?? 0}
        </span>
      ),
    },
  ];

  const blockedRows = [
    ...(defense?.blockedIPs ?? []).map((item) => ({ kind: 'ip' as const, item })),
    ...(defense?.blockedUserAgents ?? []).map((item) => ({ kind: 'ua' as const, item })),
  ];

  return (
    <>
      <PageHeader
        title="系统"
        description="运行模式、时间系统、负载调谐、审计日志、DDoS 防御与 Java 运行时。"
        extra={
          <Space>
            <Button
              icon={<SyncOutlined />}
              loading={busy === 'time:sync'}
              onClick={() =>
                void run('time:sync', '/api/time/sync', { method: 'POST', success: '已完成一轮 Roughtime 同步' })
              }
            >
              立即同步时间
            </Button>
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
          </Space>
        }
      />

      {errors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="部分系统信息获取失败"
          description={errors.join('；')}
        />
      )}

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          defaultActiveKey="mode"
          items={[
            {
              key: 'mode',
              label: '运行模式',
              children: (
                <Row gutter={[16, 16]}>
                  <Col xs={24} md={14}>
                    <Descriptions column={1} size="small" colon={false}>
                      <Descriptions.Item label="当前模式">
                        <Tag color={mode?.mode === 'backend' ? 'purple' : 'blue'}>
                          {mode?.mode ?? '—'}
                        </Tag>
                      </Descriptions.Item>
                      <Descriptions.Item label="版本">{mode?.version ?? '—'}</Descriptions.Item>
                      <Descriptions.Item label="主机名">{mode?.hostname ?? '—'}</Descriptions.Item>
                      <Descriptions.Item label="节点时间">{formatTimestamp(mode?.time)}</Descriptions.Item>
                      {mode?.mode === 'daemon' && (
                        <>
                          <Descriptions.Item label="配对">{mode.pairing ? '已启用' : '未启用'}</Descriptions.Item>
                          <Descriptions.Item label="非内网登录需配对令牌">
                            {mode.pairingRequired ? '是' : '否'}
                          </Descriptions.Item>
                        </>
                      )}
                      {mode?.mode === 'backend' && (
                        <Descriptions.Item label="已登记 Daemon">{mode.daemons ?? 0} 台</Descriptions.Item>
                      )}
                    </Descriptions>
                  </Col>
                  <Col xs={24} md={10}>
                    <Card size="small" title="Web 控制台运行约定">
                      <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
                        Web 控制台只支持连接管理后端（backend 模式），不再提供直连节点的 Daemon 模式。
                        所有节点域功能（实例、文件、容器、Jail、FRP、时间与防御等）都由管理后端透传到节点。
                      </Paragraph>
                      <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 0 }}>
                        节点域页面不带 daemonId 时，后端会自动分配一台可达节点处理。
                      </Paragraph>
                    </Card>
                  </Col>
                </Row>
              ),
            },
            {
              key: 'time',
              label: '时间系统',
              children: (
                <div>
                  <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                    <Descriptions.Item label="启用">{time?.enabled ? '是' : '否'}</Descriptions.Item>
                    <Descriptions.Item label="质量">
                      <Tag color={qualityColor[time?.quality ?? ''] ?? 'default'} style={{ marginInlineEnd: 0 }}>
                        {time?.quality ?? '—'}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="可信">{time?.trustworthy ? '是' : '否'}</Descriptions.Item>
                    <Descriptions.Item label="当前时间">{time?.now ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="偏差">
                      {time?.offsetMillis !== undefined ? `${time.offsetMillis.toFixed(2)} ms` : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="不确定度">
                      {time?.uncertaintyMillis !== undefined
                        ? `±${time.uncertaintyMillis.toFixed(2)} ms`
                        : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="频率校正">{time?.ratePpm ?? '—'} ppm</Descriptions.Item>
                    <Descriptions.Item label="step / slew">
                      {time?.steps ?? 0} / {time?.slews ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="保持时长">{formatUptime(time?.holdoverSeconds)}</Descriptions.Item>
                    <Descriptions.Item label="同步轮次">
                      {time?.totalSuccess ?? 0} / {time?.totalRounds ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="连续失败">{time?.consecutiveFailures ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="下次同步">
                      {time?.nextSyncInSeconds !== undefined ? `${time.nextSyncInSeconds}s 后` : '—'}
                    </Descriptions.Item>
                  </Descriptions>
                  {time?.lastError && (
                    <Alert
                      type="error"
                      showIcon
                      style={{ marginTop: 12 }}
                      message="最近一次错误"
                      description={time.lastError}
                    />
                  )}
                  <Table<IrixTimeServer>
                    style={{ marginTop: 16 }}
                    rowKey={(record) => record.address ?? record.name ?? ''}
                    size="small"
                    columns={serverColumns}
                    dataSource={time?.servers ?? []}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有时间源" /> }}
                  />
                </div>
              ),
            },
            {
              key: 'load',
              label: '负载调谐',
              children: (
                <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                  <Descriptions.Item label="状态">{load?.state ?? '—'}</Descriptions.Item>
                  <Descriptions.Item label="起始时间">{formatTimestamp(load?.since)}</Descriptions.Item>
                  <Descriptions.Item label="numCPU">{load?.numCPU ?? '—'}</Descriptions.Item>
                  <Descriptions.Item label="GOMAXPROCS">{load?.gomaxprocs ?? '—'}</Descriptions.Item>
                  <Descriptions.Item label="GC 百分比">{load?.gcPercent ?? '—'}%</Descriptions.Item>
                  <Descriptions.Item label="CPU 繁忙度">
                    {load?.cpuBusy !== undefined ? `${(load.cpuBusy * 100).toFixed(1)}%` : '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="goroutine">{load?.goroutines ?? '—'}</Descriptions.Item>
                  <Descriptions.Item label="堆分配">{formatBytes(load?.heapAlloc)}</Descriptions.Item>
                </Descriptions>
              ),
            },
            {
              key: 'audit',
              label: '审计日志',
              children: (
                <LogPanel
                  endpoint="/api/audit/log"
                  query={{ tail: 500 }}
                  initialText={auditLog}
                  height={440}
                  hint="默认取最后 500 行，apikey 已打码"
                />
              ),
            },
            {
              key: 'defense',
              label: 'DDoS 防御',
              children: (
                <div>
                  <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                    <Descriptions.Item label="请求总数">{defense?.stats?.requests ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="已拒绝">{defense?.stats?.rejected ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="限流">{defense?.stats?.rateLimited ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="头部违规">{defense?.stats?.headerViolations ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="命中封禁">{defense?.stats?.bannedHits ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="自动封禁 IP / UA">
                      {defense?.stats?.autoIPBans ?? 0} / {defense?.stats?.autoUABans ?? 0}
                    </Descriptions.Item>
                    <Descriptions.Item label="全局限流">{defense?.stats?.globalShed ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="在途请求">{defense?.stats?.inFlight ?? 0}</Descriptions.Item>
                    <Descriptions.Item label="跟踪 IP / UA">
                      {defense?.stats?.trackedIPs ?? 0} / {defense?.stats?.trackedUserAgents ?? 0}
                    </Descriptions.Item>
                  </Descriptions>

                  <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
                    <Col xs={24} lg={10}>
                      <Card size="small" title="手动封禁">
                        <Form
                          form={banForm}
                          layout="vertical"
                          initialValues={{ type: 'ip', minutes: 60 }}
                          onFinish={async (values) => {
                            const ok = await run('defense:ban', '/api/defense/ban', {
                              method: 'POST',
                              body: values,
                              success: '已封禁',
                            });
                            if (ok) banForm.resetFields();
                          }}
                        >
                          <Form.Item name="type" label="类型" rules={[{ required: true }]}>
                            <Select
                              options={[
                                { value: 'ip', label: 'IP' },
                                { value: 'ua', label: 'User-Agent' },
                              ]}
                            />
                          </Form.Item>
                          <Form.Item name="value" label="值" rules={[{ required: true, message: '必填' }]}>
                            <Input placeholder="1.2.3.4 或完整 UA" />
                          </Form.Item>
                          <Form.Item name="minutes" label="时长（分钟，0 = 永久）">
                            <InputNumber min={0} max={525600} style={{ width: '100%' }} />
                          </Form.Item>
                          <Form.Item name="reason" label="原因（写入审计）">
                            <Input placeholder="可选" />
                          </Form.Item>
                          <Button type="primary" htmlType="submit" loading={busy === 'defense:ban'}>
                            封禁
                          </Button>
                        </Form>
                      </Card>
                    </Col>
                    <Col xs={24} lg={14}>
                      <Card size="small" title={`封禁表 (${blockedRows.length})`}>
                        <List
                          size="small"
                          dataSource={blockedRows}
                          locale={{ emptyText: '当前没有被封禁的 IP / UA' }}
                          renderItem={({ kind, item }) => {
                            const value = String(
                              (item.value as string) ??
                                (item.ip as string) ??
                                (item.ua as string) ??
                                JSON.stringify(item),
                            );
                            return (
                              <List.Item
                                actions={[
                                  <Button
                                    key="unban"
                                    size="small"
                                    loading={busy === `unban:${value}`}
                                    onClick={() =>
                                      void run(`unban:${value}`, '/api/defense/ban', {
                                        method: 'DELETE',
                                        query: { type: kind, value },
                                        success: '已解封',
                                      })
                                    }
                                  >
                                    解封
                                  </Button>,
                                ]}
                              >
                                <Space size={8}>
                                  <Tag color={kind === 'ip' ? 'blue' : 'purple'} style={{ marginInlineEnd: 0 }}>
                                    {kind}
                                  </Tag>
                                  <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{value}</Text>
                                </Space>
                              </List.Item>
                            );
                          }}
                        />
                      </Card>
                    </Col>
                  </Row>
                </div>
              ),
            },
            {
              key: 'java',
              label: 'Java 运行时',
              children: (
                <div>
                  <Flex justify="space-between" wrap gap={12} style={{ marginBottom: 12 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      默认运行时：{String(java?.default?.version ?? '未检测到')}
                    </Text>
                    <Space size={8}>
                      <InputNumber
                        min={8}
                        max={30}
                        value={javaMajor}
                        onChange={(value) => setJavaMajor(Number(value ?? 21))}
                        addonBefore="JDK"
                        style={{ width: 140 }}
                      />
                      <Button
                        type="primary"
                        loading={busy === 'java:install'}
                        onClick={async () => {
                          setBusy('java:install');
                          try {
                            const result = await callIrix<{ jobId?: string }>('/api/runtime/java/install', {
                              method: 'POST',
                              body: { major: javaMajor },
                            });
                            message.success('安装任务已提交');
                            if (result?.jobId) {
                              setJavaJob({ open: true, status: 'pending', percent: 0 });
                              void pollJava(result.jobId);
                            }
                          } catch (error) {
                            message.error(error instanceof Error ? error.message : String(error));
                          } finally {
                            setBusy(null);
                          }
                        }}
                      >
                        安装 JDK {javaMajor}
                      </Button>
                    </Space>
                  </Flex>

                  <Table<IrixJavaRuntimeRow>
                    rowKey={(record) => String(record.version ?? record.path ?? '')}
                    size="small"
                    pagination={false}
                    dataSource={(java?.all ?? []) as IrixJavaRuntimeRow[]}
                    columns={[
                      { title: '版本', dataIndex: 'version', width: 140 },
                      {
                        title: '可用',
                        dataIndex: 'available',
                        width: 90,
                        render: (value?: boolean) => (
                          <Tag color={value === false ? 'default' : 'success'} style={{ marginInlineEnd: 0 }}>
                            {value === false ? '不可用' : '可用'}
                          </Tag>
                        ),
                      },
                      {
                        title: '路径',
                        dataIndex: 'path',
                        render: (value?: string) => (
                          <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value ?? '—'}</span>
                        ),
                      },
                      {
                        title: '',
                        key: 'ops',
                        width: 90,
                        align: 'right',
                        render: (_: unknown, record) => (
                          <Popconfirm
                            title={`卸载 JDK ${record.version ?? ''}？`}
                            okText="卸载"
                            cancelText="取消"
                            okButtonProps={{ danger: true }}
                            onConfirm={() =>
                              void run(`java:rm:${record.version}`, '/api/runtime/java', {
                                method: 'DELETE',
                                query: { major: Number(record.major ?? record.version) || 0 },
                                success: '已卸载',
                              })
                            }
                          >
                            <Button size="small" danger>
                              卸载
                            </Button>
                          </Popconfirm>
                        ),
                      },
                    ]}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有检测到 Java 运行时" />,
                    }}
                  />
                </div>
              ),
            },
            {
              key: 'pair',
              label: '配对与发现',
              children: (
                <div>
                  <Descriptions column={{ xs: 1, sm: 2, lg: 3 }} size="small" bordered>
                    <Descriptions.Item label="配对开关">{pair?.enabled ? '已启用' : '未启用'}</Descriptions.Item>
                    <Descriptions.Item label="局域网发现">
                      {pair?.discovery ? `开 (${pair?.discoveryPort ?? '—'})` : '关'}
                    </Descriptions.Item>
                    <Descriptions.Item label="对外地址">{pair?.address ?? '—'}</Descriptions.Item>
                    <Descriptions.Item label="需要配对令牌">
                      {pair?.requirePairToken ? '是' : '否'}
                    </Descriptions.Item>
                    <Descriptions.Item label="配对码有效期">
                      {pair?.codeTTLSeconds ? `${pair.codeTTLSeconds}s` : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="配对码状态">
                      {pair?.code?.valid ? (
                        <Tag color="success" style={{ marginInlineEnd: 0 }}>
                          有效 · 已用 {pair.code.uses ?? 0}/{pair.code.maxUses ?? 0}
                        </Tag>
                      ) : (
                        <Tag style={{ marginInlineEnd: 0 }}>无有效配对码</Tag>
                      )}
                    </Descriptions.Item>
                  </Descriptions>

                  <Space style={{ marginTop: 12 }} wrap>
                    <Button
                      loading={busy === 'pair:code'}
                      onClick={async () => {
                        setBusy('pair:code');
                        try {
                          const result = await callIrix<{ code?: string; expiresAt?: number }>(
                            '/api/pair/code',
                            { method: 'POST', query: { maxUses: 1 } },
                          );
                          setPairCode({ open: true, code: result?.code, expiresAt: result?.expiresAt });
                          router.refresh();
                        } catch (error) {
                          message.error(error instanceof Error ? error.message : String(error));
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      轮换配对码
                    </Button>
                    <Button
                      onClick={async () => {
                        try {
                          await callIrix('/api/pair/verify');
                          message.success('该节点可被配对（/api/pair/verify 正常）');
                        } catch (error) {
                          message.error(error instanceof Error ? error.message : String(error));
                        }
                      }}
                    >
                      探测可配对性
                    </Button>
                  </Space>

                  <Table
                    style={{ marginTop: 16 }}
                    rowKey={(record: IrixPairBackendRow) => String(record.id ?? '')}
                    size="small"
                    pagination={false}
                    dataSource={(pair?.backends ?? []) as IrixPairBackendRow[]}
                    columns={[
                      { title: '后端 ID', dataIndex: 'id', width: 160 },
                      { title: '名称', dataIndex: 'name' },
                      { title: '版本', dataIndex: 'version', width: 110 },
                      {
                        title: '最后在线',
                        dataIndex: 'lastSeenAt',
                        width: 170,
                        render: (value?: number) => (
                          <span className="tnum" style={{ fontSize: 12 }}>
                            {formatTimestamp(value)}
                          </span>
                        ),
                      },
                      { title: '来源 IP', dataIndex: 'lastIp', width: 140 },
                      {
                        title: '',
                        key: 'ops',
                        width: 90,
                        align: 'right',
                        render: (_: unknown, record: IrixPairBackendRow) => (
                          <Popconfirm
                            title="撤销该后端的配对？"
                            okText="撤销"
                            cancelText="取消"
                            okButtonProps={{ danger: true }}
                            onConfirm={() =>
                              void run(`pair:revoke:${record.id}`, '/api/pair/backends', {
                                method: 'DELETE',
                                query: { backendId: String(record.id ?? '') },
                                success: '已撤销',
                              })
                            }
                          >
                            <Button size="small" danger>
                              撤销
                            </Button>
                          </Popconfirm>
                        ),
                      },
                    ]}
                    locale={{
                      emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有已登记的后端" />,
                    }}
                  />
                </div>
              ),
            },
            ...(mode?.mode === 'backend'
              ? [
                  {
                    key: 'actions',
                    label: '动作审计',
                    children: <ActionAuditPanel />,
                  },
                ]
              : []),
          ]}
        />
      </Card>

      <Modal
        title={`JDK ${javaMajor} 安装进度`}
        open={javaJob.open}
        onCancel={() => setJavaJob({ open: false })}
        footer={<Button onClick={() => setJavaJob({ open: false })}>关闭</Button>}
        destroyOnHidden
      >
        <div style={{ fontSize: 12, color: token.colorTextSecondary }}>
          状态：{javaJob.status ?? 'pending'} · {javaJob.message ?? '处理中…'}
        </div>
        <ProgressBar percent={javaJob.percent ?? 0} />
      </Modal>

      <Modal
        title="新的配对码（只显示一次）"
        open={pairCode.open}
        onCancel={() => setPairCode({ open: false })}
        footer={<Button onClick={() => setPairCode({ open: false })}>关闭</Button>}
        destroyOnHidden
      >
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Text copyable code style={{ fontSize: 18 }}>
            {pairCode.code ?? '—'}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            有效期至 {formatTimestamp(pairCode.expiresAt)}，请在管理后端「用配对码登记」时使用。
          </Text>
        </Space>
      </Modal>
    </>
  );

  async function pollJava(jobId: string) {
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        const progress = await callIrix<{ status?: string; percent?: number; message?: string }>(
          '/api/runtime/java/install-progress',
          { query: { jobId } },
        );
        setJavaJob({
          open: true,
          status: progress?.status,
          percent: Math.round((progress?.percent ?? 0) * 100),
          message: progress?.message,
        });
        if (progress?.status === 'done' || progress?.status === 'failed') {
          if (progress.status === 'done') {
            message.success('JDK 安装完成');
            router.refresh();
          } else {
            message.error(progress?.message ?? 'JDK 安装失败');
          }
          return;
        }
      } catch (error) {
        message.error(error instanceof Error ? error.message : String(error));
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}

type IrixJavaRuntimeRow = {
  version?: string;
  available?: boolean;
  path?: string;
  [key: string]: unknown;
};

type IrixPairBackendRow = {
  id?: string;
  name?: string;
  version?: string;
  pairedAt?: number;
  lastSeenAt?: number;
  lastIp?: string;
};

function ProgressBar({ percent }: { percent: number }) {
  const { token } = theme.useToken();
  return (
    <div style={{ marginTop: 10, height: 8, borderRadius: 999, background: token.colorFillSecondary }}>
      <div
        style={{
          width: `${Math.min(100, Math.max(0, percent))}%`,
          height: '100%',
          borderRadius: 999,
          background: token.colorPrimary,
          transition: 'width .4s ease',
        }}
      />
    </div>
  );
}
