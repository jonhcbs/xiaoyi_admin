import { useEffect, useState } from 'react'
import {
  Button, Card, Col, Descriptions, Drawer, Form, Input, InputNumber, Layout, Menu, Modal, Popconfirm, Row, Select, Space, Statistic, Switch, Table, Tabs, Tag, Typography, message,
} from 'antd'
import {
  CloudDownloadOutlined, CrownOutlined, DashboardOutlined, EditOutlined, ExperimentOutlined, FileSearchOutlined, GlobalOutlined, IdcardOutlined, LockOutlined, LogoutOutlined, MailOutlined,
  PayCircleOutlined, SettingOutlined, TeamOutlined, UserOutlined,
} from '@ant-design/icons'

const { Header, Sider, Content } = Layout

type Page = 'dashboard' | 'users' | 'plans' | 'grant' | 'channels' | 'providers' | 'orders' | 'version' | 'config' | 'settings' | 'audit'

function api<T>(path: string, options: { method?: string, body?: unknown, token?: string } = {}): Promise<T> {
  return fetch(path, {
    method: options.method || 'GET',
    headers: {
      'content-type': 'application/json',
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }).then(async (response) => {
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || '请求失败')
    return data as T
  })
}

export function App() {
  const [token, setToken] = useState(localStorage.getItem('xiaoyi-admin') || '')
  const [page, setPage] = useState<Page>('dashboard')
  const [siteName, setSiteName] = useState('小易全能视频下载器')
  useEffect(() => {
    const load = () => {
      fetch('/api/client/site').then((response) => response.json()).then((data) => {
        if (data?.siteName) setSiteName(String(data.siteName))
      }).catch(() => undefined)
    }
    load()
    window.addEventListener('site-updated', load)
    return () => window.removeEventListener('site-updated', load)
  }, [token])
  if (!token) return <Login title={siteName} onToken={(value) => { localStorage.setItem('xiaoyi-admin', value); setToken(value) }} />
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider theme="light" width={220}>
        <div style={{ padding: 16, fontWeight: 650 }}>{siteName}</div>
        <Menu mode="inline" selectedKeys={[page]} defaultOpenKeys={['payment']} onClick={({ key }) => { if (key !== 'payment') setPage(key as Page) }} items={[
          { key: 'dashboard', icon: <DashboardOutlined />, label: '仪表盘' },
          { key: 'users', icon: <UserOutlined />, label: '用户管理' },
          { key: 'plans', icon: <CrownOutlined />, label: '会员套餐' },
          { key: 'grant', icon: <IdcardOutlined />, label: '会员开通' },
          {
            key: 'payment',
            icon: <PayCircleOutlined />,
            label: '支付设置',
            children: [
              { key: 'channels', label: '支付通道' },
              { key: 'providers', label: '支付渠道' },
            ],
          },
          { key: 'orders', icon: <IdcardOutlined />, label: '支付订单' },
          { key: 'version', icon: <CloudDownloadOutlined />, label: '客户端版本' },
          { key: 'config', icon: <SettingOutlined />, label: '客户端配置' },
          { key: 'settings', icon: <SettingOutlined />, label: '系统设置' },
          { key: 'audit', icon: <FileSearchOutlined />, label: '审计日志' },
        ]} />
      </Sider>
      <Layout>
        <Header style={{ background: '#fff', textAlign: 'right' }}>
          <Button icon={<LogoutOutlined />} onClick={() => { localStorage.removeItem('xiaoyi-admin'); setToken('') }}>退出</Button>
        </Header>
        <Content style={{ margin: 16 }}>
          <PageView page={page} token={token} />
        </Content>
      </Layout>
    </Layout>
  )
}

function Login({ title, onToken }: { title: string, onToken: (token: string) => void }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f5f7fb' }}>
      <Card title={title} style={{ width: 380 }}>
        <Form layout="vertical" initialValues={{ username: 'admin' }} onFinish={(values) => {
          api<{ accessToken: string }>('/api/admin/auth/login', { method: 'POST', body: values })
            .then((data) => onToken(data.accessToken))
            .catch((error) => message.error(error.message))
        }}>
          <Form.Item name="username" label="用户名" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true }]}><Input.Password /></Form.Item>
          <Button type="primary" htmlType="submit" block>登录</Button>
        </Form>
      </Card>
    </div>
  )
}

function PageView({ page, token }: { page: Page, token: string }) {
  if (page === 'dashboard') return <Dashboard token={token} />
  if (page === 'users') return <Users token={token} />
  if (page === 'plans') return <Plans token={token} />
  if (page === 'grant') return <Grant token={token} />
  if (page === 'channels') return <Channels token={token} />
  if (page === 'providers') return <Providers token={token} />
  if (page === 'orders') return <Orders token={token} />
  if (page === 'version') return <Version token={token} />
  if (page === 'config') return <ClientConfig token={token} />
  if (page === 'settings') return <Settings token={token} />
  return <Audit token={token} />
}

function Dashboard({ token }: { token: string }) {
  const [data, setData] = useState<any>(null)
  useEffect(() => { void api('/api/admin/dashboard', { token }).then(setData).catch((error) => message.error(error.message)) }, [token])
  if (!data) return <Card loading />
  const items = [
    { title: '用户', value: data.users },
    { title: '今日注册', value: data.registeredToday },
    { title: '有效会员', value: data.activeMembers },
    { title: '7 天内到期', value: data.expiring },
    { title: '今日订单', value: data.paidToday },
    { title: '今日金额', value: (data.amountToday || 0) / 100, precision: 2, prefix: '¥' },
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16 }}>
      {items.map((item) => (
        <Card key={item.title}>
          <Statistic title={item.title} value={item.value} precision={item.precision} prefix={item.prefix} />
        </Card>
      ))}
    </div>
  )
}

function Users({ token }: { token: string }) {
  const [rows, setRows] = useState<any[]>([])
  const [keyword, setKeyword] = useState('')
  const [deviceUser, setDeviceUser] = useState<{ id: string, email: string } | null>(null)
  const [resetUser, setResetUser] = useState<{ id: string, email: string } | null>(null)
  const [policy, setPolicy] = useState<{ minLength?: number, requireLetter?: boolean, requireNumber?: boolean }>({ minLength: 8, requireLetter: true, requireNumber: true })
  const [resetForm] = Form.useForm()
  const load = (next = keyword) => api<{ items: any[] }>(`/api/admin/users?pageSize=50&keyword=${encodeURIComponent(next)}`, { token }).then((data) => setRows(data.items))
  const loadPolicy = () => api<{ minLength?: number, requireLetter?: boolean, requireNumber?: boolean }>('/api/admin/settings/password_policy', { token }).then(setPolicy)
  useEffect(() => { void load(''); void loadPolicy() }, [token])
  return (
    <Card title="用户管理">
      <Input.Search placeholder="搜索邮箱" allowClear style={{ maxWidth: 320, marginBottom: 16 }} onSearch={(value) => { setKeyword(value); void load(value) }} />
      <Table rowKey="id" dataSource={rows} pagination={false} columns={[
        { title: '邮箱', dataIndex: 'email' },
        { title: '状态', dataIndex: 'status', width: 90 },
        { title: '会员', render: (_, row) => row.membership?.plan ? `${row.membership.plan.name} / ${row.membership.expireAt ? String(row.membership.expireAt).slice(0, 10) : '长期'}` : '-' },
        { title: '操作', render: (_, row) => (
          <Space>
            <a onClick={() => setDeviceUser({ id: row.id, email: row.email })}>设备</a>
            <a onClick={() => { void loadPolicy(); setResetUser({ id: row.id, email: row.email }); resetForm.resetFields() }}>重置密码</a>
            <a onClick={() => api(`/api/admin/users/${row.id}/status`, { method: 'POST', token, body: { status: row.status === 'active' ? 'disabled' : 'active' } }).then(() => load()).catch((error) => message.error(error.message))}>
              {row.status === 'active' ? '停用' : '启用'}
            </a>
          </Space>
        ) },
      ]} />
      <UserDevices token={token} user={deviceUser} onClose={() => setDeviceUser(null)} />
      <Modal title={resetUser ? `重置密码 · ${resetUser.email}` : '重置密码'} open={Boolean(resetUser)} destroyOnHidden okText="保存" onCancel={() => setResetUser(null)} onOk={() => resetForm.submit()}>
        <Form form={resetForm} layout="vertical" onFinish={(values) => api(`/api/admin/users/${resetUser?.id}/reset-password`, { method: 'POST', token, body: values }).then(() => { message.success('已重置'); setResetUser(null) }).catch((error) => message.error(error.message))}>
          <Form.Item name="password" label="新密码" extra={passwordHint(policy)} rules={[{ required: true, message: '请填写新密码' }, { validator: (_, value) => {
            if (!value) return Promise.resolve()
            const min = Number(policy.minLength) || 8
            if (String(value).length < min) return Promise.reject(new Error(`密码至少 ${min} 位`))
            if (policy.requireLetter && !/[A-Za-z]/.test(String(value))) return Promise.reject(new Error('密码需包含字母'))
            if (policy.requireNumber && !/\d/.test(String(value))) return Promise.reject(new Error('密码需包含数字'))
            return Promise.resolve()
          } }]}><Input.Password /></Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}

function UserDevices({ token, user, onClose }: { token: string, user: { id: string, email: string } | null, onClose: () => void }) {
  const [summary, setSummary] = useState<{ deviceLimit: number, used: number, devices: Array<{ id: string, deviceId: string, name: string, lastSeenAt: string | null, createdAt: string | null }> } | null>(null)
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<{ id: string, deviceId: string, name: string } | null>(null)
  const [addForm] = Form.useForm()
  const [editForm] = Form.useForm()

  async function load() {
    if (!user) return
    setLoading(true)
    try {
      setSummary(await api(`/api/admin/users/${user.id}/devices`, { token }))
    } catch (error) {
      message.error(error instanceof Error ? error.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { if (user) void load() }, [user?.id])

  return (
    <Drawer
      title={user ? `设备管理 · ${user.email}` : '设备管理'}
      width={720}
      open={Boolean(user)}
      onClose={onClose}
      destroyOnHidden
      extra={(
        <Space>
          <Button onClick={() => void load()} loading={loading}>刷新</Button>
          <Button type="primary" onClick={() => { addForm.resetFields(); setAdding(true) }}>添加设备</Button>
        </Space>
      )}
    >
      <Space style={{ marginBottom: 12 }}>
        <Tag color="blue">已用 {summary?.used ?? '-'} / {summary?.deviceLimit ?? '-'} 台</Tag>
        {user?.email ? <Tag>{user.email}</Tag> : null}
      </Space>
      <Table
        rowKey="id"
        loading={loading}
        pagination={false}
        dataSource={summary?.devices || []}
        columns={[
          { title: '设备名称', dataIndex: 'name', render: (value) => value || '未命名' },
          { title: '设备 ID', dataIndex: 'deviceId', ellipsis: true, render: (value) => <Typography.Text copyable>{value}</Typography.Text> },
          { title: '最近活跃', dataIndex: 'lastSeenAt', width: 170, render: (value) => value ? String(value).replace('T', ' ').slice(0, 16) : '-' },
          { title: '创建时间', dataIndex: 'createdAt', width: 170, render: (value) => value ? String(value).replace('T', ' ').slice(0, 16) : '-' },
          { title: '操作', width: 140, render: (_, row) => (
            <Space>
              <a onClick={() => setEditing(row)}>编辑</a>
              <Popconfirm title="确定删除该设备？对应登录会话将失效。" onConfirm={() => api(`/api/admin/users/${user?.id}/devices/${encodeURIComponent(row.id)}`, { method: 'DELETE', token }).then(() => { message.success('已删除'); return load() }).catch((error) => message.error(error.message))}>
                <a style={{ color: '#cf1322' }}>删除</a>
              </Popconfirm>
            </Space>
          ) },
        ]}
      />
      <Modal title="添加设备" open={adding} destroyOnHidden okText="添加" onCancel={() => setAdding(false)} onOk={() => addForm.submit()}>
        <Form form={addForm} layout="vertical" initialValues={{ force: false }} onFinish={(values) => api(`/api/admin/users/${user?.id}/devices`, { method: 'POST', token, body: values }).then(() => { message.success('已添加'); setAdding(false); return load() }).catch((error) => message.error(error.message))}>
          <Form.Item name="deviceId" label="设备 ID" rules={[{ required: true, message: '请输入设备 ID' }]}><Input placeholder="客户端生成的 deviceId" /></Form.Item>
          <Form.Item name="name" label="设备名称"><Input placeholder="如办公室电脑" /></Form.Item>
          <Form.Item name="force" label="强制添加" valuePropName="checked" tooltip="忽略会员设备上限；一般用于运维排障"><Switch /></Form.Item>
        </Form>
      </Modal>
      <Modal title="编辑设备" open={Boolean(editing)} destroyOnHidden okText="保存" onCancel={() => setEditing(null)} onOk={() => editForm.submit()}>
        <Form form={editForm} layout="vertical" initialValues={{ deviceId: editing?.deviceId, name: editing?.name || '' }} onFinish={(values) => api(`/api/admin/users/${user?.id}/devices/${encodeURIComponent(editing?.id || '')}`, { method: 'PATCH', token, body: values }).then(() => { message.success('已更新'); setEditing(null); return load() }).catch((error) => message.error(error.message))}>
          <Form.Item name="deviceId" label="设备 ID" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="name" label="设备名称"><Input /></Form.Item>
        </Form>
      </Modal>
    </Drawer>
  )
}

function Plans({ token }: { token: string }) {
  const [rows, setRows] = useState<any[]>([])
  const [editing, setEditing] = useState<any | 'new' | null>(null)
  const [form] = Form.useForm()
  const load = () => api<any[]>('/api/admin/plans', { token }).then(setRows)
  useEffect(() => { void load() }, [token])
  const creating = editing === 'new'
  const initial = creating || !editing
    ? { vipLevel: 1, durationDays: 30, priceCent: 900, deviceLimit: 2, features: ['全部功能'], isLifetime: false, status: 'active' }
    : { ...editing, features: editing.features?.length ? editing.features : ['全部功能'], status: editing.status === 'off' ? 'off' : 'active' }
  return (
    <Card title="会员套餐" extra={<Button type="primary" onClick={() => setEditing('new')}>新建套餐</Button>}>
      <Table rowKey="code" dataSource={rows} pagination={false} columns={[
        { title: '编码', dataIndex: 'code' },
        { title: '名称', dataIndex: 'name' },
        { title: 'VIP', dataIndex: 'vipLevel', width: 70 },
        { title: '天数', width: 80, render: (_, row) => row.isLifetime || !row.durationDays ? '-' : row.durationDays },
        { title: '价格', render: (_, row) => `¥${((row.priceCent || 0) / 100).toFixed(2)}` },
        { title: '设备数', dataIndex: 'deviceLimit', width: 80 },
        { title: '功能', render: (_, row) => <Space size={4} wrap>{(row.features || ['全部功能']).map((item: string) => <Tag key={item}>{item}</Tag>)}</Space> },
        { title: '状态', dataIndex: 'status', width: 90 },
        { title: '操作', width: 120, render: (_, row) => (
          <Space>
            <a onClick={() => setEditing(row)}>编辑</a>
            <Popconfirm title="确认删除？" onConfirm={() => api(`/api/admin/plans/${encodeURIComponent(row.code)}`, { method: 'DELETE', token }).then(() => { message.success('已删除'); return load() }).catch((error) => message.error(error.message))}>
              <a>删除</a>
            </Popconfirm>
          </Space>
        ) },
      ]} />
      <Modal title={creating ? '新建套餐' : '编辑套餐'} open={Boolean(editing)} width={520} destroyOnHidden okText="保存" onCancel={() => setEditing(null)} onOk={() => form.submit()}>
        <Form form={form} layout="vertical" initialValues={initial} onFinish={(values) => {
          const path = creating ? '/api/admin/plans' : `/api/admin/plans/${encodeURIComponent(editing.code)}`
          return api(path, { method: creating ? 'POST' : 'PUT', token, body: values })
            .then(() => { message.success(creating ? '已创建' : '已更新'); setEditing(null); return load() })
            .catch((error) => message.error(error.message))
        }}>
          {creating ? <Form.Item name="code" label="编码" rules={[{ required: true }]}><Input /></Form.Item> : null}
          <Form.Item name="name" label="名称" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="vipLevel" label="VIP等级"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="durationDays" label="天数" extra="终身套餐天数不生效"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="priceCent" label="价格(分)"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="deviceLimit" label="设备上限"><InputNumber min={1} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="features" label="功能" extra="只做标记，不单独限制功能">
            <Select mode="tags" placeholder="输入后回车添加" />
          </Form.Item>
          <Form.Item name="isLifetime" label="终身" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="status" label="状态">
            <Select options={[{ value: 'active', label: 'active' }, { value: 'off', label: 'off' }]} />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}

function Grant({ token }: { token: string }) {
  const [users, setUsers] = useState<any[]>([])
  const [plans, setPlans] = useState<any[]>([])
  useEffect(() => {
    void api<{ items: any[] }>('/api/admin/users?pageSize=100', { token }).then((data) => setUsers(data.items))
    void api<any[]>('/api/admin/plans', { token }).then(setPlans)
  }, [token])
  return (
    <Card title="会员开通">
      <Form layout="vertical" onFinish={(values) => {
        api('/api/admin/memberships/grant', { method: 'POST', token, body: values })
          .then(() => message.success('已开通'))
          .catch((error) => message.error(error.message))
      }}>
        <Form.Item name="userId" label="用户" rules={[{ required: true }]}>
          <Select options={users.map((user) => ({ value: user.id, label: user.email }))} />
        </Form.Item>
        <Form.Item name="plan" label="套餐" initialValue="month" rules={[{ required: true }]}>
          <Select options={plans.map((plan) => ({ value: plan.code, label: plan.name }))} />
        </Form.Item>
        <Form.Item name="note" label="备注"><Input /></Form.Item>
        <Button type="primary" htmlType="submit">开通 / 续期</Button>
      </Form>
    </Card>
  )
}

function Channels({ token }: { token: string }) {
  const [payment, setPayment] = useState<any>(null)
  const load = () => api('/api/admin/settings/payment', { token }).then(setPayment)
  useEffect(() => { void load() }, [token])
  if (!payment) return <Card loading />
  return (
    <Card title="支付通道">
      <Typography.Paragraph type="secondary">配置与哪家支付机构对接。通道就绪后，再到「支付渠道」里为微信 / 支付宝绑定。</Typography.Paragraph>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Card type="inner" title="XorPay">
          <Form initialValues={payment} onFinish={(values) => api('/api/admin/settings/payment', { method: 'PUT', token, body: { xorpay: values.xorpay, notifyBaseUrl: values.notifyBaseUrl } }).then(() => { message.success('XorPay 已保存'); return load() }).catch((error) => message.error(error.message))}>
            <Form.Item name={['xorpay', 'enabled']} label="启用通道" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name={['xorpay', 'aid']} label="Aid / AppId"><Input /></Form.Item>
            <Form.Item name={['xorpay', 'appSecret']} label="App Secret" extra="留空或 ****** 表示不修改已有密钥"><Input.Password /></Form.Item>
            <Form.Item name="notifyBaseUrl" label="回调基址" extra="XorPay / V免签 共用，例如 http://127.0.0.1:3780"><Input /></Form.Item>
            <Button type="primary" htmlType="submit">保存 XorPay</Button>
          </Form>
        </Card>
        <Card type="inner" title="V免签">
          <Form initialValues={payment} onFinish={(values) => api('/api/admin/settings/payment', { method: 'PUT', token, body: { vmq: values.vmq } }).then(() => { message.success('V免签已保存'); return load() }).catch((error) => message.error(error.message))}>
            <Form.Item name={['vmq', 'enabled']} label="启用通道" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name={['vmq', 'apiBase']} label="接口根地址"><Input placeholder="https://pay.example.com" /></Form.Item>
            <Form.Item name={['vmq', 'secret']} label="通讯密钥" extra="留空或 ****** 表示不修改已有密钥"><Input.Password /></Form.Item>
            <Button type="primary" htmlType="submit">保存 V免签</Button>
          </Form>
        </Card>
      </Space>
    </Card>
  )
}

function Providers({ token }: { token: string }) {
  const [payment, setPayment] = useState<any>(null)
  const load = () => api('/api/admin/settings/payment', { token }).then(setPayment)
  useEffect(() => { void load() }, [token])
  if (!payment) return <Card loading />
  const xorpayReady = Boolean(payment.xorpay?.enabled && payment.xorpay?.aid && payment.xorpay?.appSecret)
  const vmqReady = Boolean(payment.vmq?.enabled && payment.vmq?.apiBase && payment.vmq?.secret)
  const options = [{ value: 'xorpay', label: 'XorPay（当面付扫码）' }, { value: 'vmq', label: 'V免签' }]
  return (
    <Card title="支付渠道">
      <Typography.Paragraph type="secondary">XorPay {xorpayReady ? '已就绪' : '未就绪'} · V免签 {vmqReady ? '已就绪' : '未就绪'}</Typography.Paragraph>
      <Form initialValues={payment} onFinish={(values) => api('/api/admin/settings/payment', { method: 'PUT', token, body: values }).then(() => { message.success('支付渠道已保存'); return load() }).catch((error) => message.error(error.message))}>
        <Typography.Title level={5}>微信支付</Typography.Title>
        <Form.Item name={['wechat', 'enabled']} label="向用户开放" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name={['wechat', 'provider']} label="走哪条支付通道"><Select options={options} /></Form.Item>
        <Typography.Title level={5}>支付宝</Typography.Title>
        <Form.Item name={['alipay', 'enabled']} label="向用户开放" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name={['alipay', 'provider']} label="走哪条支付通道"><Select options={options} /></Form.Item>
        <Form.Item name="orderExpireMinutes" label="订单过期时间（分钟）" extra="未支付订单到时关闭，默认 5 分钟"><InputNumber min={1} max={120} /></Form.Item>
        <Button type="primary" htmlType="submit">保存</Button>
      </Form>
    </Card>
  )
}

function Orders({ token }: { token: string }) {
  const [rows, setRows] = useState<any[]>([])
  useEffect(() => { void api<any[]>('/api/admin/orders', { token }).then(setRows) }, [token])
  return (
    <Card title="支付订单">
      <Table rowKey="id" dataSource={rows} pagination={false} columns={[
        { title: '订单', dataIndex: 'id' },
        { title: '用户', dataIndex: 'email' },
        { title: '套餐', dataIndex: 'plan_code' },
        { title: '渠道', dataIndex: 'channel' },
        { title: '金额', render: (_, row) => `¥${(row.amount_cent / 100).toFixed(2)}` },
        { title: '状态', dataIndex: 'status' },
      ]} />
    </Card>
  )
}

function Version({ token }: { token: string }) {
  const [initial, setInitial] = useState<any>(null)
  useEffect(() => { void api('/api/admin/settings/client', { token }).then(setInitial) }, [token])
  if (!initial) return <Card loading />
  return (
    <Card title="客户端版本">
      <Form initialValues={initial} layout="vertical" onFinish={(values) => api('/api/admin/settings/client', { method: 'PUT', token, body: { ...values, publishedAt: new Date().toISOString() } }).then(() => message.success('已保存')).catch((error) => message.error(error.message))}>
        <Form.Item name="latestVersion" label="最新版本" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item name="minVersion" label="最低可用版本"><Input /></Form.Item>
        <Form.Item name="forceUpdate" label="强制更新" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="downloadUrl" label="安装包地址" extra="完整安装包的 HTTPS 地址。填写后按这个地址整包下载"><Input /></Form.Item>
        <Form.Item name="packageFile" label="包文件名" extra="安装包地址留空时，使用本服务器 /static/versions/ 下的这个文件"><Input /></Form.Item>
        <Form.Item name="sha256" label="SHA256" extra="整包校验值，留空则不校验"><Input /></Form.Item>
        <Button type="primary" htmlType="submit">保存发布配置</Button>
      </Form>
    </Card>
  )
}

function ClientConfig({ token }: { token: string }) {
  const [initial, setInitial] = useState<any>(null)
  useEffect(() => { void api('/api/admin/settings/config', { token }).then(setInitial) }, [token])
  if (!initial) return <Card loading />
  return (
    <Card title="客户端配置">
      <Form initialValues={initial} layout="vertical" onFinish={(values) => api('/api/admin/settings/config', { method: 'PUT', token, body: values }).then(() => message.success('已保存')).catch((error) => message.error(error.message))}>
        <Typography.Title level={5}>视频编码组件</Typography.Title>
        <Form.Item name={['ffmpeg', 'enabled']} label="安装后下载" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name={['ffmpeg', 'version']} label="版本说明"><Input /></Form.Item>
        <Form.Item name={['ffmpeg', 'ffmpegUrl']} label="ffmpeg 地址"><Input /></Form.Item>
        <Form.Item name={['ffmpeg', 'ffprobeUrl']} label="ffprobe 地址"><Input /></Form.Item>
        <Form.Item name={['ffmpeg', 'ffmpegSha256']} label="ffmpeg SHA256"><Input /></Form.Item>
        <Form.Item name={['ffmpeg', 'ffprobeSha256']} label="ffprobe SHA256"><Input /></Form.Item>
        <Button type="primary" htmlType="submit">保存</Button>
      </Form>
    </Card>
  )
}

function settingText(value: unknown, fallback = '未设置') {
  const text = String(value ?? '').trim()
  return text || fallback
}

function settingBool(value: unknown, onText = '已开启', offText = '未开启') {
  return value ? <Tag color="success">{onText}</Tag> : <Tag>{offText}</Tag>
}

function passwordHint(policy: { minLength?: number, requireLetter?: boolean, requireNumber?: boolean }) {
  const parts = [`至少 ${Number(policy.minLength) || 8} 位`]
  if (policy.requireLetter) parts.push('含字母')
  if (policy.requireNumber) parts.push('含数字')
  return parts.join('，')
}

function Settings({ token }: { token: string }) {
  const [site, setSite] = useState<any>({})
  const [mail, setMail] = useState<any>({})
  const [policy, setPolicy] = useState<any>({})
  const [membership, setMembership] = useState<any>({})
  const [editing, setEditing] = useState<'mail' | 'test' | 'site' | 'password' | 'membership' | null>(null)
  const [mailForm] = Form.useForm()
  const [testForm] = Form.useForm()
  const [siteForm] = Form.useForm()
  const [policyForm] = Form.useForm()
  const [memberForm] = Form.useForm()

  function reload() {
    return Promise.all([
      api('/api/admin/settings/mail', { token }).then(setMail),
      api('/api/admin/settings/site', { token }).then(setSite),
      api('/api/admin/settings/password_policy', { token }).then(setPolicy),
      api('/api/admin/settings/membership', { token }).then(setMembership),
    ])
  }

  useEffect(() => { void reload().catch((error) => message.error(error.message)) }, [token])

  function open(kind: NonNullable<typeof editing>) {
    setEditing(kind)
  }

  async function save(path: string, body: unknown) {
    await api(path, { method: 'PUT', token, body })
    message.success('已保存')
    setEditing(null)
    await reload()
  }

  const mailReady = Boolean(mail.host && mail.from)
  const descProps = {
    bordered: true as const,
    size: 'middle' as const,
    column: { xs: 1, sm: 1, md: 2 },
    labelStyle: { width: 140, color: 'rgba(0,0,0,0.55)' },
    contentStyle: { minWidth: 160 },
  }

  return (
    <div>
      <Typography.Title level={4} style={{ marginBottom: 4 }}>系统设置</Typography.Title>
      <Typography.Paragraph type="secondary">查看当前配置，需要时再打开表单修改</Typography.Paragraph>
      <Tabs type="card" items={[
        { key: 'mail', label: <span><MailOutlined /> 邮件服务</span>, children: (
          <Card title="SMTP 邮件服务" extra={(
            <Space>
              <Button type="primary" icon={<EditOutlined />} onClick={() => open('mail')}>编辑</Button>
              <Button icon={<ExperimentOutlined />} onClick={() => open('test')}>发送测试</Button>
            </Space>
          )}>
            <Space style={{ marginBottom: 16 }}>
              {mailReady ? <Tag color="success">已配置</Tag> : <Tag color="warning">未完整配置</Tag>}
              <Typography.Text type="secondary">用于注册验证码、找回密码等系统邮件</Typography.Text>
            </Space>
            <Descriptions {...descProps}>
              <Descriptions.Item label="SMTP 地址">{settingText(mail.host)}</Descriptions.Item>
              <Descriptions.Item label="端口">{settingText(mail.port)}</Descriptions.Item>
              <Descriptions.Item label="发件人">{settingText(mail.from)}</Descriptions.Item>
              <Descriptions.Item label="用户名">{settingText(mail.user)}</Descriptions.Item>
              <Descriptions.Item label="密码 / 授权码">{mail.pass ? <Typography.Text code>{mail.pass}</Typography.Text> : '未设置'}</Descriptions.Item>
              <Descriptions.Item label="需要验证">{settingBool(mail.auth, '是', '否')}</Descriptions.Item>
              <Descriptions.Item label="SSL">{settingBool(mail.sslEnable)}</Descriptions.Item>
              <Descriptions.Item label="STARTTLS">{settingBool(mail.starttlsEnable)}</Descriptions.Item>
              <Descriptions.Item label="SocketFactory" span={2}>
                <Typography.Text type="secondary" style={{ wordBreak: 'break-all' }}>{settingText(mail.socketFactoryClass, '默认')}</Typography.Text>
              </Descriptions.Item>
            </Descriptions>
          </Card>
        ) },
        { key: 'site', label: <span><GlobalOutlined /> 常规配置</span>, children: (
          <Card title="站点信息" extra={<Button type="primary" icon={<EditOutlined />} onClick={() => open('site')}>编辑</Button>}>
            <Descriptions {...descProps}>
              <Descriptions.Item label="站点名"><Typography.Text strong>{settingText(site.siteName, '小易全能视频下载器')}</Typography.Text></Descriptions.Item>
              <Descriptions.Item label="开放注册">{settingBool(site.registerEnabled !== false, '开放', '关闭')}</Descriptions.Item>
              <Descriptions.Item label="注册免验证码">{settingBool(site.registerWithoutCode, '已开启', '需验证码')}</Descriptions.Item>
              <Descriptions.Item label="站点 URL" span={2}>
                {site.siteUrl ? <Typography.Link href={site.siteUrl} target="_blank">{site.siteUrl}</Typography.Link> : '未设置'}
              </Descriptions.Item>
              <Descriptions.Item label="客服信息" span={2}>{settingText(site.customerService, '未填写')}</Descriptions.Item>
            </Descriptions>
          </Card>
        ) },
        { key: 'password', label: <span><LockOutlined /> 密码策略</span>, children: (
          <Card title="密码策略" extra={<Button type="primary" icon={<EditOutlined />} onClick={() => open('password')}>编辑</Button>}>
            <Typography.Paragraph type="secondary">
              当前生效规则：<Typography.Text strong>{passwordHint(policy)}</Typography.Text>
              。注册、找回密码、后台重置均按此校验。
            </Typography.Paragraph>
            <Descriptions {...descProps}>
              <Descriptions.Item label="最小长度"><Typography.Text strong>{Number(policy.minLength) || 8} 位</Typography.Text></Descriptions.Item>
              <Descriptions.Item label="需要字母">{settingBool(policy.requireLetter, '必须包含', '不要求')}</Descriptions.Item>
              <Descriptions.Item label="需要数字">{settingBool(policy.requireNumber, '必须包含', '不要求')}</Descriptions.Item>
            </Descriptions>
          </Card>
        ) },
        { key: 'membership', label: <span><TeamOutlined /> 会员策略</span>, children: (
          <Card title="会员策略" extra={<Button type="primary" icon={<EditOutlined />} onClick={() => open('membership')}>编辑</Button>}>
            <Typography.Paragraph type="secondary">控制新用户试用时长、默认可绑定设备数，以及客户端离线后的宽限时间。</Typography.Paragraph>
            <Descriptions {...descProps}>
              <Descriptions.Item label="试用天数"><Typography.Text strong>{membership.trialDays ?? 0}</Typography.Text> 天</Descriptions.Item>
              <Descriptions.Item label="默认设备上限"><Typography.Text strong>{membership.defaultDeviceLimit ?? 0}</Typography.Text> 台</Descriptions.Item>
              <Descriptions.Item label="离线宽限"><Typography.Text strong>{membership.offlineGraceHours ?? 0}</Typography.Text> 小时</Descriptions.Item>
            </Descriptions>
          </Card>
        ) },
      ]} />

      <Modal title="修改 SMTP" open={editing === 'mail'} width={640} destroyOnHidden okText="保存" onCancel={() => setEditing(null)} onOk={() => mailForm.submit()}>
        <Form form={mailForm} layout="vertical" initialValues={{ ...mail, pass: '' }} onFinish={(values) => save('/api/admin/settings/mail', { ...mail, ...values, pass: values.pass || '', enabled: Boolean(String(values.host || '').trim() && String(values.from || '').trim()) }).catch((error) => message.error(error.message))}>
          <Row gutter={16}>
            <Col span={16}><Form.Item name="host" label="SMTP 地址" rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col span={8}><Form.Item name="port" label="端口"><Input /></Form.Item></Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}><Form.Item name="from" label="发件人"><Input /></Form.Item></Col>
            <Col span={12}><Form.Item name="user" label="用户名"><Input /></Form.Item></Col>
          </Row>
          <Form.Item name="pass" label="密码 / 授权码" extra="留空表示不修改已保存的密码"><Input.Password /></Form.Item>
          <Space size="large">
            <Form.Item name="auth" label="需要验证" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name="sslEnable" label="SSL" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name="starttlsEnable" label="STARTTLS" valuePropName="checked"><Switch /></Form.Item>
          </Space>
          <Form.Item name="socketFactoryClass" label="SocketFactory" extra="一般保持默认即可"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal title="发送测试邮件" open={editing === 'test'} destroyOnHidden okText="发送" onCancel={() => setEditing(null)} onOk={() => testForm.submit()}>
        <Form form={testForm} layout="vertical" initialValues={{ to: '', title: `${site.siteName || '小易全能视频下载器'} 测试邮件`, content: '这是一封系统设置测试邮件。', isHtml: false }} onFinish={(values) => api('/api/admin/settings/mail/test', { method: 'POST', token, body: values }).then(() => { message.success('发送成功'); setEditing(null) }).catch((error) => message.error(error.message))}>
          <Form.Item name="to" label="收件人" rules={[{ required: true, message: '请填写收件人' }]}><Input /></Form.Item>
          <Form.Item name="title" label="标题"><Input /></Form.Item>
          <Form.Item name="content" label="内容"><Input.TextArea rows={4} /></Form.Item>
          <Form.Item name="isHtml" label="HTML 内容" valuePropName="checked"><Switch /></Form.Item>
        </Form>
      </Modal>

      <Modal title="编辑站点配置" open={editing === 'site'} width={560} destroyOnHidden okText="保存" onCancel={() => setEditing(null)} onOk={() => siteForm.submit()}>
        <Form form={siteForm} layout="vertical" initialValues={{ registerEnabled: site.registerEnabled !== false, registerWithoutCode: Boolean(site.registerWithoutCode), ...site, registerEnabled: site.registerEnabled !== false }} onFinish={(values) => save('/api/admin/settings/site', { ...site, ...values }).then(() => window.dispatchEvent(new Event('site-updated'))).catch((error) => message.error(error.message))}>
          <Form.Item name="siteName" label="站点名" rules={[{ required: true }]} extra="管理后台侧栏标题、登录页标题会同步此名称"><Input /></Form.Item>
          <Form.Item name="siteUrl" label="站点 URL"><Input /></Form.Item>
          <Form.Item name="registerEnabled" label="开放注册" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="registerWithoutCode" label="注册免邮箱验证码" valuePropName="checked" extra="开启后用户只需填写邮箱即可注册，不再发送/校验验证码"><Switch /></Form.Item>
          <Form.Item name="customerService" label="客服信息"><Input placeholder="微信号 / QQ / 说明文案" /></Form.Item>
        </Form>
      </Modal>

      <Modal title="编辑密码策略" open={editing === 'password'} width={480} destroyOnHidden okText="保存" onCancel={() => setEditing(null)} onOk={() => policyForm.submit()}>
        <Form form={policyForm} layout="vertical" initialValues={{ minLength: 8, requireLetter: true, requireNumber: true, ...policy }} onFinish={(values) => save('/api/admin/settings/password_policy', { minLength: Number(values.minLength), requireLetter: Boolean(values.requireLetter), requireNumber: Boolean(values.requireNumber) }).catch((error) => message.error(error.message))}>
          <Form.Item name="minLength" label="最小长度" rules={[{ required: true, message: '请填写最小长度' }]}><InputNumber min={1} max={64} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="requireLetter" label="需要包含字母" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="requireNumber" label="需要包含数字" valuePropName="checked"><Switch /></Form.Item>
        </Form>
      </Modal>

      <Modal title="编辑会员策略" open={editing === 'membership'} width={480} destroyOnHidden okText="保存" onCancel={() => setEditing(null)} onOk={() => memberForm.submit()}>
        <Form form={memberForm} layout="vertical" initialValues={membership} onFinish={(values) => save('/api/admin/settings/membership', { ...membership, trialDays: Number(values.trialDays) || 0, defaultDeviceLimit: Number(values.defaultDeviceLimit) || 0, offlineGraceHours: Number(values.offlineGraceHours) || 0 }).catch((error) => message.error(error.message))}>
          <Form.Item name="trialDays" label="试用天数"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="defaultDeviceLimit" label="默认设备上限"><InputNumber min={1} precision={0} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name="offlineGraceHours" label="离线宽限（小时）"><InputNumber min={0} precision={0} style={{ width: '100%' }} /></Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

function Audit({ token }: { token: string }) {
  const [rows, setRows] = useState<any[]>([])
  useEffect(() => { void api<any[]>('/api/admin/audit', { token }).then(setRows) }, [token])
  return (
    <Card title="审计日志">
      <Table rowKey="id" dataSource={rows} pagination={false} columns={[
        { title: '时间', dataIndex: 'created_at' },
        { title: '管理员', dataIndex: 'admin' },
        { title: '动作', dataIndex: 'action' },
        { title: '对象', dataIndex: 'target' },
      ]} />
    </Card>
  )
}
