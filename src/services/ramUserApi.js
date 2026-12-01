import request from './api'

const ramUserApi = {
  // 批量查询RAM用户
  batchQueryRamUsers(data) {
    return request({
      url: '/cloud-tools/ram/users/batch',
      method: 'post',
      data
    })
  }
}

export default ramUserApi
