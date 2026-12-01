import request from './api'

const userApi = {
  // 用户登录
  login: (params = {}) => {
    return request({
      url: '/auth',
      method: 'post',
      data: params
    })
  },

  // 获取当前用户信息
  getUserInfo: (params = {}) => {
    return request({
      url: '/me',
      method: 'get',
      params
    })
  },

  // 更新个人信息
  updateProfile: (data = {}) => {
    return request({
      url: '/me',
      method: 'put',
      data: data
    })
  },

  // 修改密码
  changePassword: (params = {}) => {
    return request({
      url: '/me/password',
      method: 'put',
      data: params
    })
  },

  // 获取用户列表
  getUsers: (params = {}) => {
    return request({
      url: '/admin/users',
      method: 'get',
      params: {
        page: 1,
        pageSize: 20,
        ...params
      }
    })
  },

  // 创建用户
  createUser: (params = {}) => {
    return request({
      url: '/admin/users',
      method: 'post',
      data: params
    })
  },

  // 更新用户信息
  updateUser: (userId, params = {}) => {
    return request({
      url: `/admin/users/${userId}`,
      method: 'put',
      data: params
    })
  },

  // 删除用户
  deleteUser: (userId) => {
    return request({
      url: `/admin/users/${userId}`,
      method: 'delete'
    })
  },

  // 重置用户密码
  resetPassword: (userId, params = {}) => {
    return request({
      url: `/admin/users/${userId}/password`,
      method: 'put',
      data: params
    })
  }
}

export default userApi
