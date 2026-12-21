'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { App, Button, Dropdown, Input, Modal, Space, Tooltip } from 'antd';
import {
  CaretRightOutlined,
  MoreOutlined,
  PoweroffOutlined,
  ReloadOutlined,
  SendOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';

type InstanceActionsProps = {
  uuid: string;
  daemonId?: string;
  started?: boolean;
  /** compact 用于表格行内，full 用于详情页 */
  variant?: 'compact' | 'full';
};

const ACTION_META = {
  open: { path: '/api/protected_instance/open', label: '启动' },
  stop: { path: '/api/protected_instance/stop', label: '停止' },
  restart: { path: '/api/protected_instance/restart', label: '重启' },
  kill: { path: '/api/protected_instance/kill', label: '强制终止' },
} as const;

type ActionKey = keyof typeof ACTION_META;

export default function InstanceActions({
  uuid,
  daemonId,
  started,
  variant = 'compact',
}: InstanceActionsProps) {
  const router = useRouter();
  const { message, modal } = App.useApp();
  const [pending, setPending] = useState<ActionKey | null>(null);
  const [commandOpen, setCommandOpen] = useState(false);
  const [command, setCommand] = useState('');
  const [sending, setSending] = useState(false);

  const runAction = async (key: ActionKey) => {
    setPending(key);
    try {
      await callIrix(ACTION_META[key].path, { query: { uuid, daemonId } });
      message.success(`${ACTION_META[key].label}指令已下发`);
      router.refresh();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setPending(null);
    }
  };

  const confirmKill = () => {
    modal.confirm({
      title: '强制终止实例？',
      content: '进程会被立即杀掉，未保存的数据可能丢失。',
      okText: '强制终止',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => runAction('kill'),
    });
  };

  const sendCommand = async () => {
    if (!command.trim()) return;
    setSending(true);
    try {
      await callIrix('/api/protected_instance/command', {
        query: { uuid, daemonId, command },
      });
      message.success('命令已下发');
      setCommand('');
      setCommandOpen(false);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setSending(false);
    }
  };

  const menuItems = [
    { key: 'restart', icon: <ReloadOutlined />, label: '重启实例' },
    { key: 'command', icon: <SendOutlined />, label: '发送命令' },
    { type: 'divider' as const },
    { key: 'kill', icon: <ThunderboltOutlined />, label: '强制终止', danger: true },
  ];

  const onMenuClick = ({ key }: { key: string }) => {
    if (key === 'command') setCommandOpen(true);
    else if (key === 'kill') confirmKill();
    else if (key === 'restart') void runAction('restart');
  };

  if (variant === 'full') {
    return (
      <>
        <Space wrap>
          <Button
            type="primary"
            icon={<CaretRightOutlined />}
            loading={pending === 'open'}
            disabled={started}
            onClick={() => runAction('open')}
          >
            启动
          </Button>
          <Button
            icon={<PoweroffOutlined />}
            loading={pending === 'stop'}
            disabled={started === false}
            onClick={() => runAction('stop')}
          >
            停止
          </Button>
          <Button
            icon={<ReloadOutlined />}
            loading={pending === 'restart'}
            onClick={() => runAction('restart')}
          >
            重启
          </Button>
          <Button icon={<SendOutlined />} onClick={() => setCommandOpen(true)}>
            发送命令
          </Button>
          <Button danger icon={<ThunderboltOutlined />} loading={pending === 'kill'} onClick={confirmKill}>
            强制终止
          </Button>
        </Space>

        <Modal
          title="向实例发送命令"
          open={commandOpen}
          onCancel={() => setCommandOpen(false)}
          onOk={sendCommand}
          okText="发送"
          cancelText="取消"
          confirmLoading={sending}
          destroyOnHidden
        >
          <Input.TextArea
            rows={3}
            value={command}
            onChange={(event) => setCommand(event.target.value)}
            placeholder="例如：say hello 或 list"
            autoFocus
          />
        </Modal>
      </>
    );
  }

  return (
    <Space size={4} onClick={(event) => event.stopPropagation()}>
      <Tooltip title={started ? '停止' : '启动'}>
        <Button
          type="text"
          size="small"
          aria-label={started ? '停止' : '启动'}
          loading={pending === 'open' || pending === 'stop'}
          icon={started ? <PoweroffOutlined /> : <CaretRightOutlined />}
          onClick={() => runAction(started ? 'stop' : 'open')}
        />
      </Tooltip>
      <Dropdown
        trigger={['click']}
        menu={{ items: menuItems, onClick: onMenuClick }}
        placement="bottomRight"
      >
        <Button type="text" size="small" aria-label="更多操作" icon={<MoreOutlined />} />
      </Dropdown>

      <Modal
        title="向实例发送命令"
        open={commandOpen}
        onCancel={() => setCommandOpen(false)}
        onOk={sendCommand}
        okText="发送"
        cancelText="取消"
        confirmLoading={sending}
        destroyOnHidden
      >
        <Input.TextArea
          rows={3}
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder="例如：say hello 或 list"
          autoFocus
        />
      </Modal>
    </Space>
  );
}
