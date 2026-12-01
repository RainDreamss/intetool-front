import request from './api'

const opApi = {
  getHostsByPublicIps: (data) => request({
    url: '/op-system/hosts/by-public-ips',
    method: 'post',
    data
  }),

  getHostsByNames: (data) => request({
    url: '/op-system/hosts/by-names',
    method: 'post',
    data
  }),

  getHostsBySeries: (data) => request({
    url: '/op-system/hosts/by-series',
    method: 'post',
    data
  }),

  getHostsByIpv6: (data) => request({
    url: '/op-system/hosts/by-ipv6',
    method: 'post',
    data
  }),

  getHostsByKeywords: (data) => request({
    url: '/op-system/hosts/by-desc',
    method: 'post',
    data
  }),

  // 按节点（机房）分页查询主机资产
  getHostsByNode: (data) => request({
    url: '/op-system/hosts/by-node',
    method: 'post',
    data
  }),

  // 获取全部节点（机房）列表
  getNodes: () => request({
    url: '/op-system/nodes',
    method: 'get'
  }),

  // 批量 ping 拨测
  pingHosts: (data) => request({
    url: '/op-system/hosts/ping',
    method: 'post',
    data
  }),

  // 批量主机 DNS 解析检查
  dnsCheck: (data) => request({
    url: '/op-system/hosts/dns-check',
    method: 'post',
    data
  })
}

export default opApi
