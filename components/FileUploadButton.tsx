'use client';

import { useState } from 'react';
import { App, Button, Upload } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { callIrix } from '@/lib/irix/browser';

type Props = {
  endpoint: string;
  label?: string;
  accept?: string;
  /** 上传成功后回调，result 为后端 data */
  onDone?: (result: unknown) => void;
  size?: 'small' | 'middle' | 'large';
};

export default function FileUploadButton({
  endpoint,
  label = '上传文件',
  accept,
  onDone,
  size = 'small',
}: Props) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);

  return (
    <Upload
      accept={accept}
      showUploadList={false}
      customRequest={async ({ file, onSuccess, onError }) => {
        setUploading(true);
        try {
          const formData = new FormData();
          formData.append('file', file as File);
          const result = await callIrix(endpoint, { method: 'POST', formData });
          message.success('上传成功');
          onSuccess?.(result);
          onDone?.(result);
        } catch (error) {
          const err = error instanceof Error ? error : new Error(String(error));
          message.error(err.message);
          onError?.(err);
        } finally {
          setUploading(false);
        }
      }}
    >
      <Button size={size} icon={<UploadOutlined />} loading={uploading}>
        {label}
      </Button>
    </Upload>
  );
}
