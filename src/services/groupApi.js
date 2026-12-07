import request from './api'

const groupApi = {
  getGroupById: (params = {}) => {
    return request({
      url: `/oper-groups/${params.gid}`,
      method: 'get'
    })
  },

  // 获取分组列表（支持分页和根据ID搜索）
  // 后端 5a41f20：分页参数统一 page / per_page（旧 page_size 不再识别），per_page 取值 1-100，超限 400 Validation_Error
  getGroups: (params = {}) => {
    return request({
      url: '/oper-groups',
      method: 'get',
      params: {
        per_page: params.per_page || 20,
        page: params.page || 1,
        ...params
      }
    })
  },

  // 创建分组 (GET请求方式)
  createGroup: (groupData) => {
    return request({
      url: '/oper-groups',
      method: 'post',
      data: groupData
    })
  },

  // 更新分组
  updateGroup: (gid, groupData) => {
    return request({
      url: `/oper-groups/${gid}`,
      method: 'put',
      data: groupData
    })
  },

  // 删除分组
  deleteGroup: (gid) => {
    return request({
      url: `/oper-groups/${gid}`,
      method: 'delete'
    })
  }
}

export default groupApi