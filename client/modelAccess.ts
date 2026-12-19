// Public console destinations only. Never interpolate account data, credentials or a return URL.
export const keyPages: Record<string, string> = {
  zhipu: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys',
  spark: 'https://console.xfyun.cn/services/cbm',
  sparkx: 'https://console.xfyun.cn/services/bmAgent',
  siliconflow: 'https://cloud.siliconflow.cn/account/ak',
  tokenhub: 'https://console.cloud.tencent.com/tokenhub/apikey?regionId=1',
  hunyuan: 'https://console.cloud.tencent.com/hunyuan/start',
  modelscope: 'https://modelscope.cn/my/myaccesstoken',
  bailian: 'https://bailian.console.aliyun.com/cn-beijing/model/settings/api-key',
  deepseek: 'https://platform.deepseek.com/api_keys',
  ark: 'https://ark.volcengine.com/region:cn-beijing/apiKey',
  moonshot: 'https://platform.kimi.com/console/api-keys',
  qianfan: 'https://console.bce.baidu.com/iam/#/iam/apikey/list',
  minimax: 'https://platform.minimax.cn/console/keys',
  stepfun: 'https://platform.stepfun.com/api/keys',
  mimo: 'https://platform.xiaomimimo.com/console/api-keys',
  baichuan: 'https://platform.baichuan-ai.com/console/apikey',
  yi: 'https://platform.lingyiwanwu.com/apikeys',
  zhinao: 'https://ai.360.com/open/zh/platform/account/keys',
  huawei: 'https://console.huaweicloud.com/modelarts/?region=cn-southwest-2#/model-studio/authmanage',
  lkeap: 'https://console.cloud.tencent.com/lkeap/settings',
}

export const credentialTips: Record<string, string> = {
  zhipu: '请选择「模型标准 API」密钥。',
  spark: '在对应版本的 HTTP 服务中复制 APIPassword。',
  sparkx: '请使用 X2 Flash 的 HTTP APIPassword。',
  bailian:
    '请使用北京地域的 API Key。个人密钥按你的百炼账号计费。如只用赠送额度，请先核对所选模型的余量并开启「免费额度用完即停」。',
  modelscope: '请在「访问令牌」页面创建用于模型推理的令牌。',
  minimax: '请选择按量付费的接口密钥。',
  qianfan: '创建 API Key 时请授权千帆模型服务。',
  huawei: '在「管理与统计 → API Key 管理」中创建并授权。',
  lkeap: '知识引擎需要单独创建专用密钥。',
  tokenhub: '使用广州地域的 TokenHub 密钥。',
  hunyuan: '仅限已开通的旧版账号。新用户请改选「腾讯云 TokenHub · 混元」。',
}

// Published terms, not an estimate of the visitor's remaining balance.
type Limits = { allowance: string; limit: string; source: string }
const glmSource = 'https://docs.bigmodel.cn/cn/guide/models/free/'
export function termsFor(provider: string, id: string, day: string): Limits | undefined {
  switch (provider + '/' + id) {
    case 'zhipu/glm-4.7-flash':
    case 'zhipu/glm-4.6v-flash':
      return {
        allowance: '免费调用，平台未公布统一的每日次数。',
        limit:
          (id === 'glm-4.7-flash'
            ? '对话上下文 200K，识图使用免费的 GLM-4.6V-Flash。'
            : '图文上下文 128K。') + '并发上限按账号权益执行。',
        source: glmSource + id,
      }
    case 'spark/lite':
      return {
        allowance: 'Lite 免费使用，需先开通服务。',
        limit: '每次最多输出 4,096 个 Token。每秒请求和并发上限以应用授权为准。',
        source: 'https://www.xfyun.cn/doc/spark/HTTP调用文档.html',
      }
    case 'siliconflow/Qwen/Qwen3-8B':
      return {
        allowance: '免费版调用费用为 0 元，需完成实名认证。',
        limit: '平台按每分钟请求数和 Token 数限流，任一达到上限即受限。具体数值见模型广场。',
        source: 'https://docs.siliconflow.cn/docs/userguide/faqs/rate-limit-and-upgradation',
      }
    case 'modelscope/Qwen/Qwen3-8B':
    case 'modelscope/Qwen/Qwen3-1.7B':
    case 'modelscope/Qwen/Qwen2.5-Coder-32B-Instruct':
      return {
        allowance: '每日登录可领 200 魔粒，绑定阿里云账号可再领 50 魔粒。',
        limit: '需完善个人信息。短期魔粒有效期 24 小时，按模型扣减，实际次数取决于余额和单次消耗。',
        source: 'https://modelscope.cn/posts/435591',
      }
    case 'tokenhub/hy4':
    case 'tokenhub/hy4-flash':
      return {
        allowance:
          day <= '2026-12-31'
            ? '新人体验包每款语言模型 100 万 Token，每个主账号限领一次。'
            : '本期新人活动已结束，已领取的额度请在控制台查看。',
        limit: '本期领取截至 2026 年 12 月 31 日，领取后 1 年有效。用完默认停用，已开通后付费则继续计费。',
        source: 'https://cloud.tencent.com/document/product/1823/130053',
      }
    case 'hunyuan/hunyuan-lite':
      return {
        allowance: '旧版账号的试用额度和到期日以原控制台为准。',
        limit: '不适用 TokenHub 新人包。请核对剩余量、并发上限和后付费设置后再调用。',
        source: keyPages.hunyuan,
      }
  }
}
