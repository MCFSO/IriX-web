'use client';

import { useRouter } from 'next/navigation';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Flex,
  Row,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import PageHeader from '@/components/PageHeader';
import StatusTag, { isRunning } from '@/components/StatusTag';
import InstanceActions from '@/components/InstanceActions';
import ConsoleTerminal from '@/components/ConsoleTerminal';
import FileBrowser from '@/components/FileBrowser';
import JsonBlock from '@/components/JsonBlock';
import InstanceLogsTab from '@/components/instance/InstanceLogsTab';
import InstanceMetricsTab from '@/components/instance/InstanceMetricsTab';
import InstancePluginsTab from '@/components/instance/InstancePluginsTab';
import InstanceBackupsTab from '@/components/instance/InstanceBackupsTab';
import { formatBytes, formatTimestamp } from '@/lib/format';
import type {
  IrixBackupItem,
  IrixFileList,
  IrixInstanceDetail,
  IrixInstanceStats,
  IrixMetricSample,
  IrixPluginItem,
} from '@/lib/irix/types';

const { Text } = Typography;

type InstanceDetailViewProps = {
  uuid: string;
  daemonId?: string;
  detail?: IrixInstanceDetail | null;
  log: string;
  historyLog: string;
  stats?: IrixInstanceStats | null;
  samples: IrixMetricSample[];
  plugins: IrixPluginItem[];
  backups: IrixBackupItem[];
  files?: IrixFileList | null;
  filesError?: string;
  sideErrors: string[];
  error?: string;
};

export default function InstanceDetailView({
  uuid,
  daemonId,
  detail,
  log,
  historyLog,
  stats,
  samples,
  plugins,
  backups,
  files,
  filesError,
  sideErrors,
  error,
}: InstanceDetailViewProps) {
  const router = useRouter();
  const config = detail?.config;
  const running = isRunning(detail?.status);

  return (
    <>
      <PageHeader
        title={config?.nickname || uuid}
        description={`实例 ${uuid}${daemonId ? ` · Daemon ${daemonId}` : ''}`}
        extra={
          <Space>
            <StatusTag status={detail?.status} />
            <Button icon={<ReloadOutlined />} onClick={() => router.refresh()}>
              刷新
            </Button>
          </Space>
        }
      />

      {error && (
        <Alert
          type="error"
          showIcon
          message="实例详情获取失败"
          description={error}
          style={{ marginBottom: 16 }}
        />
      )}

      {sideErrors.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="部分数据获取失败"
          description={sideErrors.join('；')}
          style={{ marginBottom: 16 }}
        />
      )}

      <Card size="small" style={{ marginBottom: 16 }}>
        <Flex justify="space-between" align="center" gap={12} wrap>
          <InstanceActions
            uuid={uuid}
            daemonId={detail?.daemonId ?? daemonId}
            started={running}
            variant="full"
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {config?.type ? `类型 ${config.type}` : ''}
            {detail?.space !== undefined ? ` · 占用 ${formatBytes(detail.space)}` : ''}
            {stats?.uptimeSec ? ` · 已运行 ${formatMinutes(stats.uptimeSec)}` : ''}
          </Text>
        </Flex>
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={16}>
          <Card styles={{ body: { paddingTop: 8 } }}>
            <Tabs
              defaultActiveKey="console"
              destroyOnHidden
              items={[
                {
                  key: 'console',
                  label: '控制台输出',
                  children: (
                    <ConsoleTerminal
                      uuid={uuid}
                      daemonId={detail?.daemonId ?? daemonId}
                      initialLog={log}
                      running={running}
                    />
                  ),
                },
                {
                  key: 'history',
                  label: '历史日志',
                  children: (
                    <InstanceLogsTab
                      uuid={uuid}
                      daemonId={detail?.daemonId ?? daemonId}
                      initialText={historyLog}
                    />
                  ),
                },
                {
                  key: 'metrics',
                  label: '监控指标',
                  children: <InstanceMetricsTab uuid={uuid} stats={stats} samples={samples} />,
                },
                {
                  key: 'files',
                  label: '文件管理',
                  children: (
                    <FileBrowser uuid={uuid} initial={files ?? null} initialError={filesError} />
                  ),
                },
                {
                  key: 'plugins',
                  label: `插件${plugins.length ? ` (${plugins.length})` : ''}`,
                  children: <InstancePluginsTab items={plugins} />,
                },
                {
                  key: 'backups',
                  label: `备份与快照${backups.length ? ` (${backups.length})` : ''}`,
                  children: (
                    <InstanceBackupsTab
                      uuid={uuid}
                      daemonId={detail?.daemonId ?? daemonId}
                      items={backups}
                    />
                  ),
                },
                {
                  key: 'raw',
                  label: '原始配置',
                  children: <JsonBlock value={detail} maxHeight={460} />,
                },
              ]}
            />
          </Card>
        </Col>

        <Col xs={24} xl={8}>
          <Card title="实例信息" style={{ marginBottom: 16 }}>
            <Descriptions column={1} size="small" colon={false}>
              <Descriptions.Item label="运行状态">
                <StatusTag status={detail?.status} />
              </Descriptions.Item>
              <Descriptions.Item label="实例类型">{config?.type ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="版本">{detail?.info?.version ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="启动命令">
                <span style={{ fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all' }}>
                  {config?.startCommand ?? '—'}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="工作目录">
                <span style={{ fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all' }}>
                  {config?.cwd ?? '—'}
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="输入编码">{config?.ie ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="输出编码">{config?.oe ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {formatTimestamp(config?.createDatetime)}
              </Descriptions.Item>
              <Descriptions.Item label="最后启动">
                {formatTimestamp(config?.lastDatetime)}
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="进程指标">
            <Descriptions column={1} size="small" colon={false}>
              <Descriptions.Item label="进程 CPU">
                {stats?.cpuPercent !== undefined
                  ? `${stats.cpuPercent.toFixed(1)}%`
                  : typeof detail?.processInfo?.cpu === 'number'
                    ? `${detail.processInfo.cpu.toFixed(1)}%`
                    : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="进程内存">
                {stats?.memoryMb !== undefined
                  ? `${stats.memoryMb} MB`
                  : formatBytes(detail?.processInfo?.memory ?? detail?.processInfo?.totalMemory)}
              </Descriptions.Item>
              <Descriptions.Item label="目录占用">{formatBytes(detail?.space)}</Descriptions.Item>
              <Descriptions.Item label="玩家数">
                {typeof detail?.info?.maxPlayers === 'number' && detail.info.maxPlayers > 0 ? (
                  <Tag style={{ marginInlineEnd: 0 }}>
                    {detail.info.currentPlayers ?? 0} / {detail.info.maxPlayers}
                  </Tag>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="TPS">{stats?.tps ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="PID">{stats?.pid ?? processPid(detail)}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>
      </Row>
    </>
  );
}

function processPid(detail?: IrixInstanceDetail | null): string | number {
  const value = detail?.processInfo?.pid;
  return typeof value === 'number' ? value : '—';
}

function formatMinutes(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours} 小时 ${minutes} 分`;
  return `${minutes} 分钟`;
}
