'use client';

import { useCallback, useState } from 'react';
import type { Key } from 'react';
import {
  Alert,
  App,
  Button,
  Flex,
  Input,
  Modal,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd';
import type { TableProps } from 'antd';
import {
  CloudDownloadOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  FileAddOutlined,
  FileOutlined,
  FolderAddOutlined,
  FolderOutlined,
  HomeOutlined,
  ReloadOutlined,
  RestOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';
import type { IrixFileEntry, IrixFileList, IrixTicket, IrixTrashItem } from '@/lib/irix/types';
import { formatBytes, formatTimestamp } from '@/lib/format';

const { Text } = Typography;

type FileBrowserProps = {
  uuid: string;
  daemonId?: string;
  initial: IrixFileList | null;
  initialError?: string;
};

function joinPath(base: string, name: string): string {
  const prefix = base && base !== '/' ? base.replace(/\/+$/, '') : '';
  return `${prefix}/${name}`;
}

function parentPath(path: string): string {
  const trimmed = (path || '/').replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return '/';
  const index = trimmed.lastIndexOf('/');
  return index <= 0 ? '/' : trimmed.slice(0, index);
}

export default function FileBrowser({ uuid, daemonId, initial, initialError }: FileBrowserProps) {
  const { message } = App.useApp();
  const { token } = theme.useToken();

  const [target, setTarget] = useState('/');
  const [data, setData] = useState<IrixFileList | null>(initial);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(initialError);
  const [selected, setSelected] = useState<Key[]>([]);

  // 新建目录 / 新建文件
  const [createOpen, setCreateOpen] = useState<null | 'mkdir' | 'touch'>(null);
  const [createName, setCreateName] = useState('');

  // 文件编辑器
  const [editor, setEditor] = useState<{ open: boolean; path: string; text: string; loading: boolean }>(
    { open: false, path: '', text: '', loading: false },
  );

  // 票据
  const [ticket, setTicket] = useState<{ open: boolean; title: string; value?: IrixTicket; hint?: string }>(
    { open: false, title: '' },
  );

  // 回收站
  const [trash, setTrash] = useState<{ open: boolean; items: IrixTrashItem[]; loading: boolean }>({
    open: false,
    items: [],
    loading: false,
  });

  const load = useCallback(
    async (nextTarget: string, nextPage: number) => {
      setLoading(true);
      setError(undefined);
      try {
        const result = await callIrix<IrixFileList>('/api/files/list', {
          query: { uuid, daemonId, target: nextTarget, page: nextPage, page_size: 100 },
        });
        setData(result);
        setTarget(nextTarget);
        setPage(nextPage);
        setSelected([]);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [uuid, daemonId],
  );

  const runFileAction = async (
    path: string,
    options: { method?: 'POST' | 'PUT' | 'DELETE'; query?: Record<string, string>; body?: unknown; success: string },
  ) => {
    setLoading(true);
    try {
      await callIrix(path, {
        method: options.method,
        query: { uuid, daemonId, ...options.query },
        body: options.body,
      });
      message.success(options.success);
      await load(target, page);
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const selectedPaths = data
    ? data.items.filter((item) => selected.includes(item.name)).map((item) => joinPath(target, item.name))
    : [];

  const openEditor = async (record: IrixFileEntry) => {
    const path = joinPath(target, record.name);
    setEditor({ open: true, path, text: '', loading: true });
    try {
      const text = await callIrix<string>('/api/files', {
        method: 'PUT',
        query: { uuid, daemonId },
        body: { target: path },
      });
      setEditor({ open: true, path, text: typeof text === 'string' ? text : JSON.stringify(text, null, 2), loading: false });
    } catch (err) {
      setEditor({ open: false, path: '', text: '', loading: false });
      message.error(err instanceof Error ? err.message : String(err));
    }
  };

  const saveEditor = async () => {
    const path = editor.path;
    setEditor((prev) => ({ ...prev, loading: true }));
    try {
      await callIrix<string>('/api/files', {
        method: 'PUT',
        query: { uuid, daemonId },
        body: { target: path, text: editor.text },
      });
      message.success('已保存');
      setEditor({ open: false, path: '', text: '', loading: false });
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
      setEditor((prev) => ({ ...prev, loading: false }));
    }
  };

  const requestDownload = async (record: IrixFileEntry) => {
    const filePath = joinPath(target, record.name);
    try {
      const value = await callIrix<IrixTicket>('/api/files/download', {
        method: 'POST',
        query: { uuid, daemonId, file_name: filePath },
      });
      setTicket({
        open: true,
        title: `下载票据 · ${record.name}`,
        value,
        hint: value?.addr
          ? `${value.addr.replace(/\/+$/, '')}/download/${value.password}${filePath}`
          : undefined,
      });
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    }
  };

  const requestUpload = async () => {
    try {
      const value = await callIrix<IrixTicket>('/api/files/upload', {
        method: 'POST',
        query: { uuid, daemonId, upload_dir: target },
      });
      setTicket({
        open: true,
        title: `上传票据 · ${target}`,
        value,
        hint: value?.addr
          ? `curl -F "file=@本地文件" "${value.addr.replace(/\/+$/, '')}/upload/${value.password}${target === '/' ? '/' : target}/"`
          : undefined,
      });
    } catch (err) {
      message.error(err instanceof Error ? err.message : String(err));
    }
  };

  const openTrash = async () => {
    setTrash({ open: true, items: [], loading: true });
    try {
      const result = await callIrix<{ items?: IrixTrashItem[] }>('/api/files/trash/list', {
        query: { uuid, daemonId },
      });
      setTrash({ open: true, items: result?.items ?? [], loading: false });
    } catch (err) {
      setTrash({ open: true, items: [], loading: false });
      message.error(err instanceof Error ? err.message : String(err));
    }
  };

  const submitCreate = async () => {
    const name = createName.trim();
    if (!name) {
      message.warning('请输入名称');
      return;
    }
    const path = createOpen === 'mkdir' ? '/api/files/mkdir' : '/api/files/touch';
    await runFileAction(path, {
      method: 'POST',
      body: { target: joinPath(target, name) },
      success: createOpen === 'mkdir' ? '目录已创建' : '文件已创建',
    });
    setCreateOpen(null);
    setCreateName('');
  };

  const columns: TableProps<IrixFileEntry>['columns'] = [
    {
      title: '名称',
      dataIndex: 'name',
      render: (_: unknown, record) => {
        const isDir = record.type === 0;
        const content = (
          <Space size={8}>
            {isDir ? (
              <FolderOutlined style={{ color: token.colorWarning }} />
            ) : (
              <FileOutlined style={{ color: token.colorTextTertiary }} />
            )}
            <span style={{ fontWeight: isDir ? 550 : 400 }}>{record.name}</span>
          </Space>
        );
        return isDir ? (
          <a onClick={() => void load(joinPath(target, record.name), 1)}>{content}</a>
        ) : (
          <a onClick={() => void openEditor(record)}>{content}</a>
        );
      },
    },
    {
      title: '大小',
      dataIndex: 'size',
      width: 100,
      align: 'right',
      render: (size: number, record) =>
        record.type === 0 ? (
          <span style={{ color: token.colorTextTertiary }}>—</span>
        ) : (
          <span className="tnum">{formatBytes(size)}</span>
        ),
    },
    {
      title: '修改时间',
      dataIndex: 'mtime',
      width: 170,
      render: (mtime: number) => (
        <span className="tnum" style={{ fontSize: 12, color: token.colorTextSecondary }}>
          {formatTimestamp(mtime)}
        </span>
      ),
    },
    {
      title: '权限',
      dataIndex: 'mode',
      width: 100,
      render: (mode: string) => (
        <Tag variant="outlined" style={{ marginInlineEnd: 0, fontFamily: 'monospace' }}>
          {mode || '—'}
        </Tag>
      ),
    },
    {
      title: '',
      key: 'ops',
      width: 108,
      align: 'right',
      render: (_: unknown, record) => (
        <Space size={2}>
          {record.type === 1 && (
            <Button
              type="text"
              size="small"
              aria-label="编辑"
              icon={<EditOutlined />}
              onClick={() => void openEditor(record)}
            />
          )}
          <Button
            type="text"
            size="small"
            aria-label="下载票据"
            icon={<CloudDownloadOutlined />}
            onClick={() => void requestDownload(record)}
          />
          <Popconfirm
            title={`删除 ${record.name}？`}
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() =>
              void runFileAction('/api/files', {
                method: 'DELETE',
                body: { targets: [joinPath(target, record.name)] },
                success: '已删除',
              })
            }
          >
            <Button type="text" size="small" danger aria-label="删除" icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 10 }}>
        <Space size={8} wrap>
          <Button size="small" icon={<HomeOutlined />} disabled={target === '/'} onClick={() => void load('/', 1)}>
            根目录
          </Button>
          <Button
            size="small"
            icon={<UpOutlined />}
            disabled={target === '/'}
            onClick={() => void load(parentPath(target), 1)}
          >
            上级
          </Button>
          <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={() => void load(target, page)}>
            刷新
          </Button>
          <span style={{ fontSize: 12, color: token.colorTextSecondary, fontFamily: 'monospace' }}>{target}</span>
        </Space>

        <Space size={6} wrap>
          <Button size="small" icon={<FolderAddOutlined />} onClick={() => setCreateOpen('mkdir')}>
            新建目录
          </Button>
          <Button size="small" icon={<FileAddOutlined />} onClick={() => setCreateOpen('touch')}>
            新建文件
          </Button>
          <Button size="small" icon={<CloudUploadOutlined />} onClick={() => void requestUpload()}>
            上传票据
          </Button>
          <Button size="small" icon={<RestOutlined />} onClick={() => void openTrash()}>
            回收站
          </Button>
        </Space>
      </Flex>

      {selected.length > 0 && (
        <Alert
          type="info"
          style={{ marginBottom: 10 }}
          message={
            <Flex gap={8} wrap align="center">
              <span>已选 {selected.length} 项</span>
              <Button
                size="small"
                onClick={() =>
                  void runFileAction('/api/files/compress', {
                    method: 'POST',
                    body: { type: 1, source: joinPath(target, 'archive.zip'), targets: selectedPaths },
                    success: '压缩任务已提交',
                  })
                }
              >
                压缩为 zip
              </Button>
              <Button
                size="small"
                onClick={() =>
                  void runFileAction('/api/files/trash', {
                    method: 'POST',
                    body: { uuid, daemonId, targets: selectedPaths },
                    success: '已移入回收站',
                  })
                }
              >
                移入回收站
              </Button>
              <Popconfirm
                title={`删除选中的 ${selected.length} 项？`}
                okText="删除"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() =>
                  void runFileAction('/api/files', {
                    method: 'DELETE',
                    body: { targets: selectedPaths },
                    success: '已删除',
                  })
                }
              >
                <Button size="small" danger>
                  删除
                </Button>
              </Popconfirm>
            </Flex>
          }
        />
      )}

      {error && (
        <Alert type="error" showIcon message="文件列表加载失败" description={error} style={{ marginBottom: 12 }} />
      )}

      <Table<IrixFileEntry>
        rowKey="name"
        size="small"
        loading={loading}
        columns={columns}
        dataSource={data?.items ?? []}
        scroll={{ x: 'max-content' }}
        rowSelection={{
          selectedRowKeys: selected,
          onChange: (keys) => setSelected(keys),
        }}
        pagination={
          data && data.total > (data.pageSize || 100)
            ? {
                current: data.page,
                pageSize: data.pageSize || 100,
                total: data.total,
                size: 'small',
                showSizeChanger: false,
                onChange: (nextPage) => void load(target, nextPage),
              }
            : false
        }
      />

      {data?.absolutePath && (
        <div style={{ marginTop: 8, fontSize: 12, color: token.colorTextTertiary }}>
          绝对路径：<span style={{ fontFamily: 'monospace' }}>{data.absolutePath}</span>
        </div>
      )}

      {/* 新建目录 / 文件 */}
      <Modal
        title={createOpen === 'mkdir' ? '新建目录' : '新建文件'}
        open={createOpen !== null}
        onCancel={() => setCreateOpen(null)}
        onOk={() => void submitCreate()}
        okText="创建"
        cancelText="取消"
        destroyOnHidden
      >
        <Input
          value={createName}
          onChange={(event) => setCreateName(event.target.value)}
          placeholder={createOpen === 'mkdir' ? '目录名，例如 plugins' : '文件名，例如 server.properties'}
          onPressEnter={() => void submitCreate()}
          autoFocus
        />
        <Text type="secondary" style={{ fontSize: 12 }}>
          将创建在 <Text code>{target}</Text> 下
        </Text>
      </Modal>

      {/* 文件编辑器 */}
      <Modal
        title={<span style={{ fontFamily: 'monospace' }}>{editor.path}</span>}
        open={editor.open}
        onCancel={() => setEditor({ open: false, path: '', text: '', loading: false })}
        onOk={() => void saveEditor()}
        okText="保存"
        cancelText="关闭"
        width={760}
        confirmLoading={editor.loading}
        destroyOnHidden
      >
        <Input.TextArea
          rows={18}
          value={editor.text}
          onChange={(event) => setEditor((prev) => ({ ...prev, text: event.target.value }))}
          style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}
        />
      </Modal>

      {/* 票据 */}
      <Modal
        title={ticket.title}
        open={ticket.open}
        onCancel={() => setTicket({ open: false, title: '' })}
        footer={<Button onClick={() => setTicket({ open: false, title: '' })}>关闭</Button>}
        destroyOnHidden
      >
        {ticket.value && (
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <div>
              票据密码：<Text copyable code>{ticket.value.password ?? '—'}</Text>
            </div>
            <div>
              直连地址：<Text copyable code>{ticket.value.addr ?? '—'}</Text>
            </div>
            {ticket.value.upload_dir && (
              <div>
                上传目录：<Text code>{ticket.value.upload_dir}</Text>
              </div>
            )}
            {ticket.hint && (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  命令示例
                </Text>
                <pre style={{ margin: '4px 0 0', padding: 10, borderRadius: 8, background: token.colorFillQuaternary, fontSize: 12, overflowX: 'auto' }}>
                  {ticket.hint}
                </pre>
              </div>
            )}
            <Text type="secondary" style={{ fontSize: 12 }}>
              票据 10 分钟内有效。
            </Text>
          </Space>
        )}
      </Modal>

      {/* 回收站 */}
      <Modal
        title="回收站"
        open={trash.open}
        onCancel={() => setTrash({ open: false, items: [], loading: false })}
        width={720}
        destroyOnHidden
        footer={
          <Space>
            <Popconfirm
              title="清空回收站？"
              description="将永久删除全部条目，不可恢复。"
              okText="清空"
              okButtonProps={{ danger: true }}
              cancelText="取消"
              onConfirm={async () => {
                try {
                  await callIrix('/api/files/trash/empty', {
                    method: 'POST',
                    body: { uuid, daemonId },
                  });
                  message.success('回收站已清空');
                  setTrash({ open: false, items: [], loading: false });
                } catch (err) {
                  message.error(err instanceof Error ? err.message : String(err));
                }
              }}
            >
              <Button danger>清空回收站</Button>
            </Popconfirm>
            <Button onClick={() => setTrash({ open: false, items: [], loading: false })}>关闭</Button>
          </Space>
        }
      >
        <Table<IrixTrashItem>
          rowKey="id"
          size="small"
          loading={trash.loading}
          dataSource={trash.items}
          pagination={false}
          locale={{ emptyText: '回收站是空的' }}
          columns={[
            { title: '名称', dataIndex: 'name' },
            {
              title: '原路径',
              dataIndex: 'originalPath',
              render: (value: string) => (
                <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{value}</span>
              ),
            },
            {
              title: '大小',
              dataIndex: 'size',
              width: 90,
              align: 'right',
              render: (size: number) => <span className="tnum">{formatBytes(size)}</span>,
            },
            {
              title: '删除时间',
              dataIndex: 'deletedAt',
              width: 160,
              render: (ms: number) => (
                <span className="tnum" style={{ fontSize: 12 }}>
                  {formatTimestamp(ms)}
                </span>
              ),
            },
            {
              title: '',
              key: 'ops',
              width: 84,
              render: (_: unknown, record) => (
                <Button
                  size="small"
                  onClick={async () => {
                    try {
                      await callIrix('/api/files/trash/restore', {
                        method: 'POST',
                        body: { uuid, daemonId, ids: [record.id] },
                      });
                      message.success('已恢复');
                      void openTrash();
                      void load(target, page);
                    } catch (err) {
                      message.error(err instanceof Error ? err.message : String(err));
                    }
                  }}
                >
                  恢复
                </Button>
              ),
            },
          ]}
        />
      </Modal>
    </div>
  );
}
