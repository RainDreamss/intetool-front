import request from './api'

const groupApi = {
  getGroupById: (params = {}) => {
    return request({
      url: `/oper-groups/${params.gid}`,
      method: 'get'
    })
  },

  // 获取分组列表（支持分页和根据ID搜索）
  getGroups: (params = {}) => {
    return request({
      url: '/oper-groups',
      method: 'get',
      params: {
        page_size: params.page_size || 20,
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