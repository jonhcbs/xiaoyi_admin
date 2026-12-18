(function () {
  const ZH = {
    appName: '小易全能视频下载器',
    loginTitle: '登录 / 注册',
    accountTitle: '账号',
    authSub: '登录后可购买会员、同步套餐额度',
    login: '登录',
    register: '注册',
    email: '邮箱',
    password: '密码',
    emailPlaceholder: '请输入邮箱',
    passwordPlaceholder: '请输入密码',
    code: '验证码',
    codePlaceholder: '邮箱验证码',
    sendCode: '发验证码',
    registerLogin: '注册并登录',
    needEmailPassword: '请填写邮箱和密码',
    loginOk: '登录成功，正在返回客户端…',
    loginFail: '登录失败',
    codeSent: '验证码已发送',
    sendFail: '发送失败',
    needEmail: '请填写邮箱',
    registerOk: '注册成功，正在返回客户端…',
    registerFail: '注册失败',
    passwordMin: '密码至少 {n} 位',
    passwordLetter: '密码需包含字母',
    passwordNumber: '密码需包含数字',
    atLeast: '至少 {n} 位',
    withLetter: '含字母',
    withNumber: '含数字',
    listSep: '，',
    badResponse: '服务器响应异常',
    requestFailed: '请求失败',
    backToApp: '登录成功，请返回客户端',
    currentPlan: '当前套餐',
    payPlan: '支付套餐',
    planStatus: '套餐状态',
    statusOn: '已激活',
    statusOff: '未激活',
    validUntil: '有效期至',
    remainTime: '剩余时长',
    deviceCap: '设备上限',
    todayQuota: '今日额度',
    devices: '设备',
    lifetimeValid: '长期有效',
    myDevices: '我的设备',
    deviceMeta: '已绑定 {used} / {limit} 台。可移除不再使用的设备以腾出名额。',
    deviceUnit: '{used} / {limit} 台',
    refreshDevices: '刷新设备列表',
    noDevices: '暂无设备',
    thisDevice: '（本机）',
    unnamed: '未命名设备',
    recent: '最近',
    remove: '移除',
    removeConfirm: '确定移除该设备？对应登录会话也会失效。',
    removed: '已移除',
    removeFail: '移除失败',
    devicesFail: '加载设备失败',
    referral: '推荐有礼',
    referralDesc: '把推荐码分享给朋友，TA 注册成功后双方可获得试用加时（具体规则以官方说明为准）。',
    myCode: '我的推荐码',
    codeCopied: '推荐码已复制',
    lifetime: '长期',
    unlimited: '不限',
    quota: '已用 {used} · 剩余 {remain}',
    loadFail: '加载失败',
    buy: '购买 / 续费套餐',
    refresh: '刷新状态',
    logout: '退出登录',
    goPay: '去支付',
    payMethod: '支付方式',
    choosePlan: '选择套餐',
    payHint: '支付成功后自动开通 / 续期',
    payTitle: '扫码支付',
    payAfter: '付款后自动延长会员权益',
    scanTip: '请使用对应 App 扫一扫完成支付',
    qrMaking: '生成中…',
    noQr: '没有拿到付款码',
    waitingPay: '等待付款',
    waitingCountdown: '等待付款 · {time}',
    orderExpired: '订单已过期',
    loading: '加载中…',
    noPlans: '暂无可购买套餐',
    plansFail: '套餐加载失败',
    noMethods: '暂无可用支付方式',
    payOk: '支付成功',
    payOkToast: '支付成功，会员已生效',
    orderFail: '下单失败',
    badNotify: '支付回调地址无效，需要公网可访问的地址',
    methodsFail: '支付方式加载失败',
    days: '{n} 天',
    tagSep: '、',
    trial: '体验会员',
    monthly: '月度会员',
    yearly: '年度会员',
    lifetimePlan: '终身会员',
    allFeatures: '全部功能',
    wechat: '微信支付',
    alipay: '支付宝',
    mailOff: '邮件未配置',
    registerClosed: '暂未开放注册',
    badCode: '验证码不正确',
    emailTaken: '这个邮箱已经注册',
    badLogin: '邮箱或密码不正确',
    disabled: '账号已停用',
    noDevice: '缺少设备标识',
    deviceLimit: '设备数量已达上限，请先在其他电脑退出',
    signInFirst: '请先登录',
    planMissing: '套餐不存在',
    payClosed: '这个支付方式未开启',
    orderMissing: '订单不存在',
  }

  const EN = {
    appName: 'Xiaoyi All-in-One Video Downloader',
    loginTitle: 'Sign in / Register',
    accountTitle: 'Account',
    authSub: 'Sign in to buy a membership and sync your plan.',
    login: 'Sign in',
    register: 'Register',
    email: 'Email',
    password: 'Password',
    emailPlaceholder: 'Email',
    passwordPlaceholder: 'Password',
    code: 'Code',
    codePlaceholder: 'Email code',
    sendCode: 'Send code',
    registerLogin: 'Register and sign in',
    needEmailPassword: 'Enter your email and password',
    loginOk: 'Signed in. Returning to the app…',
    loginFail: 'Sign-in failed',
    codeSent: 'Code sent',
    sendFail: 'Could not send the code',
    needEmail: 'Enter your email',
    registerOk: 'Registered. Returning to the app…',
    registerFail: 'Registration failed',
    passwordMin: 'Use at least {n} characters',
    passwordLetter: 'Include a letter',
    passwordNumber: 'Include a number',
    atLeast: 'At least {n} characters',
    withLetter: 'a letter',
    withNumber: 'a number',
    listSep: ', ',
    badResponse: 'The server response was not valid',
    requestFailed: 'Request failed',
    backToApp: 'Signed in. Return to the app.',
    currentPlan: 'Plan',
    payPlan: 'Plan',
    planStatus: 'Status',
    statusOn: 'Active',
    statusOff: 'Inactive',
    validUntil: 'Valid until',
    remainTime: 'Time left',
    deviceCap: 'Device limit',
    todayQuota: 'Today',
    devices: 'Devices',
    lifetimeValid: 'No expiry',
    myDevices: 'My devices',
    deviceMeta: '{used} of {limit} devices are linked. Remove one you no longer use to free a slot.',
    deviceUnit: '{used} / {limit}',
    refreshDevices: 'Refresh devices',
    noDevices: 'No devices yet',
    thisDevice: ' (this device)',
    unnamed: 'Unnamed device',
    recent: 'Last seen',
    remove: 'Remove',
    removeConfirm: 'Remove this device? Its sign-in will stop working.',
    removed: 'Removed',
    removeFail: 'Could not remove the device',
    devicesFail: 'Could not load devices',
    referral: 'Invite friends',
    referralDesc: 'Share your code. After a friend registers, both of you can receive extra trial time. The official rules apply.',
    myCode: 'My code',
    codeCopied: 'Code copied',
    lifetime: 'No expiry',
    unlimited: 'Unlimited',
    quota: 'Used {used} · {remain} left',
    loadFail: 'Could not load the account',
    buy: 'Buy or renew',
    refresh: 'Refresh',
    logout: 'Sign out',
    goPay: 'Pay',
    payMethod: 'Payment method',
    choosePlan: 'Choose a plan',
    payHint: 'The plan starts or renews after payment',
    payTitle: 'Scan to pay',
    payAfter: 'Membership extends after payment',
    scanTip: 'Scan with the matching app to pay',
    qrMaking: 'Creating the code…',
    noQr: 'No payment code was returned',
    waitingPay: 'Waiting for payment',
    waitingCountdown: 'Waiting · {time}',
    orderExpired: 'Order expired',
    loading: 'Loading…',
    noPlans: 'No plans are available',
    plansFail: 'Could not load plans',
    noMethods: 'No payment methods are available',
    payOk: 'Payment received',
    payOkToast: 'Payment received. Your membership is active.',
    orderFail: 'Could not create the order',
    badNotify: 'The payment callback address must be reachable from the public internet',
    methodsFail: 'Could not load payment methods',
    days: '{n} days',
    tagSep: ', ',
    trial: 'Trial',
    monthly: 'Monthly',
    yearly: 'Yearly',
    lifetimePlan: 'Lifetime',
    allFeatures: 'All features',
    wechat: 'WeChat Pay',
    alipay: 'Alipay',
    mailOff: 'Email is not configured',
    registerClosed: 'Registration is closed',
    badCode: 'The code is incorrect',
    emailTaken: 'This email is already registered',
    badLogin: 'Email or password is incorrect',
    disabled: 'This account is disabled',
    noDevice: 'Missing device id',
    deviceLimit: 'This account has reached its device limit. Sign out on another computer first.',
    signInFirst: 'Please sign in',
    planMissing: 'This plan does not exist',
    payClosed: 'This payment method is turned off',
    orderMissing: 'Order not found',
  }

  const ERRORS = {
    '邮件未配置': 'mailOff',
    '请填写邮箱': 'needEmail',
    '暂未开放注册': 'registerClosed',
    '验证码不正确': 'badCode',
    '这个邮箱已经注册': 'emailTaken',
    '邮箱或密码不正确': 'badLogin',
    '账号已停用': 'disabled',
    '缺少设备标识': 'noDevice',
    '设备数量已达上限，请先在其他电脑退出': 'deviceLimit',
    '请先登录': 'signInFirst',
    '套餐不存在': 'planMissing',
    '这个支付方式未开启': 'payClosed',
    '下单失败': 'orderFail',
    '订单不存在': 'orderMissing',
    '支付回调地址无效，需要公网可访问的地址': 'badNotify',
    '设备不存在': 'removeFail',
    '密码需包含字母': 'passwordLetter',
    '密码需包含数字': 'passwordNumber',
    '请求失败': 'requestFailed',
    '服务器响应异常': 'badResponse',
  }

  const PLANS = {
    '体验会员': 'trial',
    '月度会员': 'monthly',
    '年度会员': 'yearly',
    '终身会员': 'lifetimePlan',
    '全部功能': 'allFeatures',
    '微信支付': 'wechat',
    '支付宝': 'alipay',
  }

  function qs(name) {
    return new URL(window.location.href).searchParams.get(name) || ''
  }

  function lang() {
    return qs('lang') === 'en' ? 'en' : 'zh-CN'
  }

  function t(key, vars) {
    const table = lang() === 'en' ? EN : ZH
    let text = table[key] || ZH[key] || key
    if (vars) {
      Object.keys(vars).forEach(function (name) {
        text = text.replace('{' + name + '}', String(vars[name]))
      })
    }
    return text
  }

  function localizeError(message) {
    const text = String(message || '')
    if (lang() !== 'en') return text
    if (ERRORS[text]) return t(ERRORS[text])
    const min = text.match(/^密码至少 (\d+) 位$/)
    if (min) return t('passwordMin', { n: min[1] })
    return text
  }

  function labelOf(text) {
    if (lang() !== 'en') return text
    const key = PLANS[text]
    return key ? t(key) : text
  }

  function applyI18n(root) {
    document.documentElement.lang = lang() === 'en' ? 'en' : 'zh-CN'
    const titleKey = document.documentElement.getAttribute('data-i18n-title')
    if (titleKey) document.title = t(titleKey)
    const scope = root || document
    scope.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'))
    })
    scope.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.placeholder = t(el.getAttribute('data-i18n-placeholder'))
    })
  }

  function apiBase() {
    return (qs('api') || location.origin).replace(/\/$/, '')
  }

  function deviceId() {
    return qs('deviceId') || 'h5-device'
  }

  function deviceName() {
    return qs('deviceName') || 'xiaoyi-h5'
  }

  function toast(msg) {
    let el = document.querySelector('.toast')
    if (!el) {
      el = document.createElement('div')
      el.className = 'toast'
      document.body.appendChild(el)
    }
    el.textContent = msg
    el.classList.add('show')
    setTimeout(() => el.classList.remove('show'), 2200)
  }

  async function request(path, options) {
    const headers = Object.assign(
      { 'Content-Type': 'application/json', Accept: 'application/json' },
      (options && options.headers) || {},
    )
    const res = await fetch(apiBase() + path, Object.assign({}, options || {}, { headers }))
    let data = null
    try {
      data = await res.json()
    } catch (e) {
      throw new Error(t('badResponse'))
    }
    if (!res.ok) {
      const error = new Error(localizeError((data && data.error) || t('requestFailed')))
      error.status = res.status
      throw error
    }
    return data
  }

  function emitAuth(payload) {
    try {
      if (window.xiaoyiHost && window.xiaoyiHost.auth) {
        window.xiaoyiHost.auth(payload)
        return true
      }
    } catch (e) {}
    toast(t('backToApp'))
    return false
  }

  function emitLogout() {
    try {
      if (window.xiaoyiHost && window.xiaoyiHost.logout) {
        window.xiaoyiHost.logout()
        return true
      }
    } catch (e) {}
    return false
  }

  function emitRefresh() {
    try {
      if (window.xiaoyiHost && window.xiaoyiHost.refresh) {
        window.xiaoyiHost.refresh()
        return true
      }
    } catch (e) {}
    return false
  }

  function getToken() {
    return qs('token') || sessionStorage.getItem('xiaoyi_access_token') || ''
  }

  function saveTokenLocal(accessToken) {
    if (accessToken) sessionStorage.setItem('xiaoyi_access_token', accessToken)
  }

  function authHeaders() {
    const token = getToken()
    return token ? { Authorization: 'Bearer ' + token } : {}
  }

  function fmtTime(iso) {
    if (!iso) return '-'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return String(iso)
    const pad = (n) => (n < 10 ? '0' + n : '' + n)
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  }

  function yuan(cent) {
    return '¥' + (Number(cent || 0) / 100).toFixed(2)
  }

  window.XY = {
    qs,
    lang,
    t,
    labelOf,
    applyI18n,
    apiBase,
    deviceId,
    deviceName,
    toast,
    request,
    emitAuth,
    emitLogout,
    emitRefresh,
    getToken,
    saveTokenLocal,
    authHeaders,
    fmtTime,
    yuan,
  }
})()
