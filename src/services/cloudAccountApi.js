import request from './api'

const cloudAccountApi = {
  // 获取云账号列表（分页）
  getCloudAccounts(params = {}) {
    return request({
      url: '/cloud-accounts',
      method: 'get',
      params
    })
  },

  // 创建云账号
  createCloudAccount(data) {
    return request({
      url: '/cloud-accounts',
      method: 'post',
      data
    })
  },

  // 更新云账号
  updateCloudAccount(id, data) {
    return request({
      url: `/cloud-accounts/${id}`,
      method: 'put',
      data
    })
  },

  // 删除云账号
  deleteCloudAccount(id) {
    return request({
      url: `/cloud-accounts/${id}`,
      method: 'delete'
    })
  }
}

export default cloudAccountApi
