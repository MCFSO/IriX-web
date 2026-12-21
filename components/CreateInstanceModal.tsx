'use client';

import { useEffect, useState } from 'react';
import { Alert, App, Form, Input, InputNumber, Modal, Select } from 'antd';
import { callIrix } from '@/lib/irix/browser';
import type { IrixBackendDaemon } from '@/lib/irix/types';

type CreateValues = {
  daemonId?: string;
  nickname: string;
  type: string;
  startCommand: string;
  stopCommand?: string;
  cwd: string;
  port?: number;
};

type Props = {
  open: boolean;
  onClose: () => void;
  /** 创建成功后的回调（附带所选 daemonId，后端模式） */
  onCreated: (uuid: string, daemonId?: string) => void;
  /** 管理后端模式：可选节点列表 */
  daemons?: IrixBackendDaemon[];
  backendMode: boolean;
};

const TYPE_OPTIONS = [
  { value: 'universal', label: '通用（universal）' },
  { value: 'minecraft', label: 'Minecraft Java' },
  { value: 'bedrock', label: 'Bedrock' },
  { value: 'java', label: 'Java 程序' },
  { value: 'srcds', label: 'Source 引擎（srcds）' },
  { value: 'custom', label: '自定义' },
];

/**
 * 创建实例（POST /api/instance）。
 *
 * 管理后端（backend）模式下必须选择所属 Daemon：请求带 daemonId，BFF → 后端代理 → 节点。
 * 节点（daemon）模式下直接在当前节点创建。
 */
export default function CreateInstanceModal({ open, onClose, onCreated, daemons = [], backendMode }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<CreateValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      form.resetFields();
      form.setFieldsValue({
        type: 'universal',
        stopCommand: 'stop',
        port: 25565,
        daemonId: backendMode ? daemons.find((d) => d.online)?.id ?? daemons[0]?.id : undefined,
      });
    }
  }, [open, backendMode, daemons, form]);

  const submit = async () => {
    let values: CreateValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (backendMode && !values.daemonId) {
      message.error('请选择要创建实例的节点');
      return;
    }
    setSubmitting(true);
    try {
      const body = {
        nickname: values.nickname.trim(),
        type: values.type || 'universal',
        startCommand: values.startCommand.trim(),
        stopCommand: (values.stopCommand ?? '').trim() || 'stop',
        cwd: values.cwd.trim(),
        pingConfig: { port: values.port ?? 25565 },
      };
      const created = await callIrix<{ instanceUuid?: string }>('/api/instance', {
        method: 'POST',
        query: backendMode ? { daemonId: values.daemonId } : undefined,
        body,
      });
      const uuid = created?.instanceUuid;
      if (!uuid) {
        message.warning('实例已提交，但响应里没有 instanceUuid');
        onClose();
        return;
      }
      message.success('实例已创建');
      onClose();
      onCreated(uuid, values.daemonId);
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const noDaemon = backendMode && daemons.length === 0;

  return (
    <Modal
      title="创建实例"
      open={open}
      onCancel={onClose}
      onOk={() => void submit()}
      okText="创建"
      cancelText="取消"
      confirmLoading={submitting}
      okButtonProps={{ disabled: noDaemon }}
      destroyOnHidden
      width={560}
    >
      {noDaemon && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="还没有登记可用的 Daemon"
          description="请先到「集群 → 管理后端」登记节点，再回来创建实例。"
        />
      )}
      <Form form={form} layout="vertical" requiredMark="optional">
        {backendMode && (
          <Form.Item name="daemonId" label="所属节点（Daemon）" rules={[{ required: true, message: '请选择节点' }]}>
            <Select
              placeholder="选择在哪个节点上创建实例"
              options={daemons.map((daemon) => ({
                value: daemon.id ?? '',
                label: `${daemon.name || daemon.hostname || daemon.id} · ${daemon.address ?? ''}${
                  daemon.online === false ? '（离线）' : daemon.online ? '（在线）' : ''
                }`,
              }))}
            />
          </Form.Item>
        )}
        <Form.Item name="nickname" label="实例名称" rules={[{ required: true, message: '请输入实例名称' }]}>
          <Input placeholder="例如：生存战争" maxLength={80} />
        </Form.Item>
        <Form.Item name="type" label="实例类型">
          <Select options={TYPE_OPTIONS} />
        </Form.Item>
        <Form.Item name="startCommand" label="启动命令" rules={[{ required: true, message: '请输入启动命令' }]}>
          <Input placeholder="例如：java -jar server.jar nogui" />
        </Form.Item>
        <Form.Item name="stopCommand" label="停止命令（发送到控制台的文本）">
          <Input placeholder="stop" />
        </Form.Item>
        <Form.Item
          name="cwd"
          label="工作目录"
          rules={[{ required: true, message: '请输入工作目录' }]}
          extra="目录不能是磁盘根目录或系统目录；相对路径按节点进程的工作目录解析。"
        >
          <Input placeholder="例如：instances/demo 或 C:\irix\instances\demo" />
        </Form.Item>
        <Form.Item name="port" label="游戏端口（可选）">
          <InputNumber min={1} max={65535} style={{ width: 200 }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
