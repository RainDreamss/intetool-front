import request from './api'

const ipApi = {
  // 查询IP实例信息（精确查询）
  queryIpInstances: (data) => request({
    url: '/cloud-tools/ip/instances',
    method: 'post',
    data
  }),
  // IP模糊查询（批量查询）
  queryIpLocation: (data) => request({
    url: '/cloud-tools/ip/location/batch-with-details',
    method: 'post',
    data
  }),
  // 获取地域列表（与共享带宽相同接口）
  fetchRegions: () => request({
    url: '/cloud-tools/aliyun/regions',
    method: 'get'
  })
}

export default ipApi
