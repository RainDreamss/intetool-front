import request from './api'

const hostsApi = {
  // =======================================
  // 一、远程主机元数据（Metadata）CRUD
  // =======================================

  // 1. 获取远程主机列表（分页）
  getRemoteHosts: (params) => request({
    url: '/remotehosts',
    method: 'get',
    params
  }),

  // 2. 创建远程主机记录
  createRemoteHost: (data) => request({
    url: '/remotehosts',
    method: 'post',
    data
  }),

  // 3. 更新远程主机信息
  updateRemoteHost: (hostId, data) => request({
    url: `/remotehosts/${hostId}`,
    method: 'put',
    data
  }),

  // 4. 删除远程主机记录
  deleteRemoteHost: (hostId) => request({
    url: `/remotehosts/${hostId}`,
    method: 'delete'
  }),

  // =======================================
  // 二、远程主机 /etc/hosts 文件操作
  // =======================================

  // 5. 读取远程主机的 /etc/hosts 内容（分页）
  readHosts: (data) => request({
    url: '/remotehosts/read',
    method: 'post',
    data
  }),

  // 6. 批量添加 hosts 条目
  bulkAddHosts: (data) => request({
    url: '/remotehosts/bulk-add',
    method: 'post',
    data
  }),

  // 7. 批量删除 hosts 条目
  bulkDeleteHosts: (data) => request({
    url: '/remotehosts/bulk-delete',
    method: 'post',
    data
  }),

  // 8. 批量搜索 hosts 条目
  batchSearch: (data) => request({
    url: '/remotehosts/batch-search',
    method: 'post',
    data
  })
}

export default hostsApi
