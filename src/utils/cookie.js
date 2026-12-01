/**
 * Cookie管理工具
 */
const cookie = {
  /**
   * 设置Cookie
   * @param {string} name Cookie名称
   * @param {string} value Cookie值
   * @param {number} days 过期天数
   * @param {string} path 路径
   */
  set: (name, value, days = 30, path = '/') => {
    const expires = new Date()
    expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000)
    document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires.toUTCString()};path=${path};SameSite=Lax`
  },

  /**
   * 获取Cookie
   * @param {string} name Cookie名称
   * @returns {string|null} Cookie值，如果不存在则返回null
   */
  get: (name) => {
    const cookieValue = document.cookie
      .split('; ')
      .find(row => row.startsWith(`${name}=`))
      ?.split('=')[1]
    return cookieValue ? decodeURIComponent(cookieValue) : null
  },

  /**
   * 删除Cookie
   * @param {string} name Cookie名称
   * @param {string} path 路径
   */
  remove: (name, path = '/') => {
    document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=${path};SameSite=Lax`
  },

  /**
   * 检查Cookie是否存在
   * @param {string} name Cookie名称
   * @returns {boolean} 是否存在
   */
  exists: (name) => {
    return document.cookie.split('; ').some(row => row.startsWith(`${name}=`))
  },

  /**
   * 清除所有Cookie
   * @param {string} path 路径
   */
  clearAll: (path = '/') => {
    document.cookie.split('; ').forEach(cookie => {
      const name = cookie.split('=')[0]
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=${path};SameSite=Lax`
    })
  }
}

export default cookie