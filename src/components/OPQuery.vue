<template>
  <div class="op-query-container">
    <el-card class="box-card">
      <!-- 页面标题已由导航栏承载，注释卡片头部
      <template #header>
        <div class="card-header">
          <span>OP查询</span>
        </div>
      </template>
      -->
      <div class="card-content">
        <el-card class="search-card" :class="{ 'search-card-collapsed': searchCollapsed }" shadow="hover">
          <template #header>
            <div class="search-card-header" @click="toggleSearchCollapse">
              <div class="search-card-header-left">
                <el-icon class="collapse-icon">
                  <ArrowDown v-if="!searchCollapsed" />
                  <ArrowRight v-else />
                </el-icon>
                <span class="collapse-title">查询条件</span>
                <el-tag v-if="searchCollapsed && tableData.length > 0" size="small" type="info" class="collapse-summary-tag">
                  点击展开可再次查询
                </el-tag>
              </div>
              <div class="search-card-header-right" @click.stop>
                <el-checkbox v-model="autoCollapse" size="small">查询后自动折叠</el-checkbox>
              </div>
            </div>
          </template>
          <div v-show="!searchCollapsed">
          <el-form label-position="top">
            <el-row :gutter="20" align="stretch">
              <el-col :span="8">
                <el-form-item>
                  <div class="query-type-block">
                    <div class="query-type-label">
                      <span>查询方式</span>
                      <el-tooltip
                        content="[按主机名查询] 与 [按编号查询] 支持按查询顺序返回结果；[按公网IP查询] 和 [按IPv6查询] 暂不支持按查询顺序返回；[按用途查询] 为模糊搜索（最多50个关键词）；[按节点查询] 展示该节点下全部主机资产；后两者支持分页。"
                        placement="top"
                        effect="dark"
                      >
                        <el-icon class="info-icon">
                          <InfoFilled />
                        </el-icon>
                      </el-tooltip>
                    </div>
                    <el-radio-group v-model="queryType" class="query-options-grid" @change="onQueryTypeChange">
                      <el-radio value="hostnames">按主机名查询</el-radio>
                      <el-radio value="series">按编号查询</el-radio>
                      <el-radio value="public_ips">按公网IP查询</el-radio>
                      <el-radio value="ipv6_addresses">按IPv6查询</el-radio>
                      <el-radio value="keywords">按用途查询</el-radio>
                      <el-radio value="node">按节点查询</el-radio>
                    </el-radio-group>
                    <div class="query-buttons">
                      <el-button
                        type="primary"
                        @click="handleQuery"
                        :loading="loading"
                        :disabled="queryButtonDisabled"
                      >
                        {{ loading ? '查询中...' : '查询' }}
                      </el-button>
                      <el-button @click="handleClear">清空</el-button>
                    </div>
                  </div>
                </el-form-item>
              </el-col>
              <el-col :span="16">
                <el-form-item v-if="queryType === 'node'" class="input-form-item" label="选择节点（机房）">
                  <el-select
                    v-model="selectedNodeId"
                    filterable
                    placeholder="请选择节点（支持搜索）"
                    style="width: 100%"
                    :loading="nodesLoading"
                    @change="onNodeChange"
                  >
                    <el-option-group v-for="group in groupedNodes" :key="group.label" :label="group.label">
                      <el-option
                        v-for="node in group.children"
                        :key="node.id"
                        :label="node.fname"
                        :value="node.id"
                      >
                        <span>{{ node.fname }}</span>
                        <span class="node-option-type">{{ node.ftype_name }}</span>
                      </el-option>
                    </el-option-group>
                  </el-select>
                  <div class="input-tip">共 {{ nodeList.length }} 个节点，按节点类型分组；选中后自动查询该节点下全部主机资产（支持分页）</div>
                </el-form-item>
                <el-form-item v-else class="input-form-item" :label="queryType === 'public_ips' ? '公网IP列表' : queryType === 'ipv6_addresses' ? 'IPv6列表' : queryType === 'keywords' ? '关键词列表' : queryType === 'hostnames' ? '主机名列表' : '编号列表'">
                  <el-input
                    v-model="inputText"
                    type="textarea"
                    :placeholder="placeholderText"
                    class="input-textarea-fill"
                  />
                  <div class="input-tip">
                    <template v-if="queryType === 'keywords'">
                      每行一个关键词，最多50个，每个至少2个字符。当前: {{ itemCount }} 个
                      <span v-if="itemCount > 50" class="error-text">（超出限制！）</span>
                    </template>
                    <template v-else>
                      每行一个，最多100个。当前: {{ itemCount }} 个
                      <span v-if="itemCount > 100" class="error-text">（超出限制！）</span>
                    </template>
                  </div>
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
          </div>
        </el-card>

        <div v-if="tableData.length > 0" class="result-section">
          <div class="result-header">
            <span>查询结果 ({{ isPagedResult ? `${total} 条` : `${tableData.length} 条` }})</span>
            <div class="result-actions">
              <el-button type="danger" size="small" plain @click="openPingDialog">
                <el-icon><Connection /></el-icon>
                Ping拨测
              </el-button>
              <el-button type="primary" size="small" plain @click="openDnsDialog">
                <el-icon><Link /></el-icon>
                DNS检查
              </el-button>
              <el-button type="info" size="small" @click="copySelectedOrAll">
                <el-icon><DocumentCopy /></el-icon>
                一键复制
              </el-button>
              <el-button type="warning" size="small" @click="openHostsDialog">
                <el-icon><Plus /></el-icon>
                添加到Hosts
              </el-button>
              <el-button type="primary" size="small" @click="openHostsManageDialog">
                <el-icon><Search /></el-icon>
                Hosts管理
              </el-button>
              <el-button type="success" size="small" @click="exportToExcel">
                <el-icon><Download /></el-icon>
                导出Excel
              </el-button>
            </div>
          </div>

          <!-- 未查询到的项提示 -->
          <el-alert
            v-if="missingItems.length > 0"
            class="missing-alert"
            type="warning"
            :closable="false"
            show-icon
          >
            <template #title>
              <span>以下 {{ missingItems.length }} 项未查询到结果：</span>
            </template>
            <div class="missing-items">
              <el-tag
                v-for="(item, index) in missingItems"
                :key="index"
                type="warning"
                size="small"
                class="missing-tag"
              >
                {{ item }}
              </el-tag>
            </div>
          </el-alert>
          
          <el-table
            ref="queryTableRef"
            :data="tableData"
            stripe
            fit
            style="width: 100%; flex: 1; min-height: 0;"
            height="100%"
            resizable
            border
            class="no-border-table"
            @selection-change="handleQuerySelectionChange"
          >
            <el-table-column type="selection" width="45" />
            <el-table-column prop="fhost_name" sortable>
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'fhost_name'" @mouseleave="hoverColumn = ''">
                  <span>主机名</span>
                  <el-icon 
                    v-show="hoverColumn === 'fhost_name'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('fhost_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">主机名:</span>
                        <span class="tooltip-value">{{ scope.row.fhost_name }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.fhost_name)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-fhost_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.fhost_name }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-fhost_name` && scope.row.fhost_name" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.fhost_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="fdesc">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'fdesc'" @mouseleave="hoverColumn = ''">
                  <span>描述</span>
                  <el-icon 
                    v-show="hoverColumn === 'fdesc'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('fdesc')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">描述:</span>
                        <span class="tooltip-value">{{ scope.row.fdesc }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.fdesc)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-fdesc`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.fdesc }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-fdesc` && scope.row.fdesc" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.fdesc)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="fwide_ip">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'fwide_ip'" @mouseleave="hoverColumn = ''">
                  <span>公网IP</span>
                  <el-icon 
                    v-show="hoverColumn === 'fwide_ip'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('fwide_ip')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">公网IP:</span>
                        <span class="tooltip-value">{{ scope.row.fwide_ip }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.fwide_ip)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-fwide_ip`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.fwide_ip }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-fwide_ip` && scope.row.fwide_ip" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.fwide_ip)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="flan_ip">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'flan_ip'" @mouseleave="hoverColumn = ''">
                  <span>内网IP</span>
                  <el-icon 
                    v-show="hoverColumn === 'flan_ip'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('flan_ip')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">内网IP:</span>
                        <span class="tooltip-value">{{ scope.row.flan_ip }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.flan_ip)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-flan_ip`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.flan_ip }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-flan_ip` && scope.row.flan_ip" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.flan_ip)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="fipv6_address">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'fipv6_address'" @mouseleave="hoverColumn = ''">
                  <span>IPv6</span>
                  <el-icon
                    v-show="hoverColumn === 'fipv6_address'"
                    class="copy-icon"
                    @click.stop="copyColumn('fipv6_address')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">IPv6:</span>
                        <span class="tooltip-value">{{ formatIpv6(scope.row.fipv6_address) }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(formatIpv6(scope.row.fipv6_address))"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-fipv6_address`" @mouseleave="hoverCell = ''">
                    <span>{{ formatIpv6(scope.row.fipv6_address) }}</span>
                    <el-icon
                      v-show="hoverCell === `${scope.$index}-fipv6_address` && formatIpv6(scope.row.fipv6_address)"
                      class="copy-icon cell-copy"
                      @click.stop="copyCell(formatIpv6(scope.row.fipv6_address))"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="fseries">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'fseries'" @mouseleave="hoverColumn = ''">
                  <span>设备编号</span>
                  <el-icon 
                    v-show="hoverColumn === 'fseries'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('fseries')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">设备编号:</span>
                        <span class="tooltip-value">{{ scope.row.fseries }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.fseries)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-fseries`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.fseries }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-fseries` && scope.row.fseries" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.fseries)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="f_group_name">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'f_group_name'" @mouseleave="hoverColumn = ''">
                  <span>分组名称</span>
                  <el-icon 
                    v-show="hoverColumn === 'f_group_name'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('f_group_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">分组名称:</span>
                        <span class="tooltip-value">{{ scope.row.f_group_name }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.f_group_name)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-f_group_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.f_group_name }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-f_group_name` && scope.row.f_group_name" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.f_group_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <!-- <el-table-column prop="f_workline_name">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'f_workline_name'" @mouseleave="hoverColumn = ''">
                  <span>业务线</span>
                  <el-icon
                    v-show="hoverColumn === 'f_workline_name'"
                    class="copy-icon"
                    @click.stop="copyColumn('f_workline_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">业务线:</span>
                        <span class="tooltip-value">{{ scope.row.f_workline_name }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyCell(scope.row.f_workline_name)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-f_workline_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.f_workline_name }}</span>
                    <el-icon
                      v-show="hoverCell === `${scope.$index}-f_workline_name` && scope.row.f_workline_name"
                      class="copy-icon cell-copy"
                      @click.stop="copyCell(scope.row.f_workline_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="f_device_type_name">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'f_device_type_name'" @mouseleave="hoverColumn = ''">
                  <span>资源类型</span>
                  <el-icon
                    v-show="hoverColumn === 'f_device_type_name'"
                    class="copy-icon"
                    @click.stop="copyColumn('f_device_type_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">资源类型:</span>
                        <span class="tooltip-value">{{ scope.row.f_device_type_name }}<template v-if="scope.row.f_resource_type_name">（{{ scope.row.f_resource_type_name }}）</template></span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyCell(scope.row.f_device_type_name)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-f_device_type_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.f_device_type_name }}</span>
                    <el-icon
                      v-show="hoverCell === `${scope.$index}-f_device_type_name` && scope.row.f_device_type_name"
                      class="copy-icon cell-copy"
                      @click.stop="copyCell(scope.row.f_device_type_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="f_os_name">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'f_os_name'" @mouseleave="hoverColumn = ''">
                  <span>操作系统</span>
                  <el-icon
                    v-show="hoverColumn === 'f_os_name'"
                    class="copy-icon"
                    @click.stop="copyColumn('f_os_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">操作系统:</span>
                        <span class="tooltip-value">{{ scope.row.f_os_name }}</span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyCell(scope.row.f_os_name)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-f_os_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.f_os_name }}</span>
                    <el-icon
                      v-show="hoverCell === `${scope.$index}-f_os_name` && scope.row.f_os_name"
                      class="copy-icon cell-copy"
                      @click.stop="copyCell(scope.row.f_os_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
            <el-table-column prop="f_node_name">
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'f_node_name'" @mouseleave="hoverColumn = ''">
                  <span>节点/机房</span>
                  <el-icon
                    v-show="hoverColumn === 'f_node_name'"
                    class="copy-icon"
                    @click.stop="copyColumn('f_node_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip placement="top" :show-after="300" effect="dark">
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">节点/机房:</span>
                        <span class="tooltip-value">{{ scope.row.f_node_name }}<template v-if="scope.row.f_node_type_name">（{{ scope.row.f_node_type_name }}）</template></span>
                        <el-icon class="copy-icon tooltip-copy" @click.stop="copyCell(scope.row.f_node_name)">
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-f_node_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.f_node_name }}</span>
                    <el-icon
                      v-show="hoverCell === `${scope.$index}-f_node_name` && scope.row.f_node_name"
                      class="copy-icon cell-copy"
                      @click.stop="copyCell(scope.row.f_node_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column> -->
            <el-table-column prop="flast_name" min-width="100" show-overflow-tooltip>
              <template #header>
                <div class="column-header" @mouseenter="hoverColumn = 'flast_name'" @mouseleave="hoverColumn = ''">
                  <span>最后修改人</span>
                  <el-icon 
                    v-show="hoverColumn === 'flast_name'" 
                    class="copy-icon" 
                    @click.stop="copyColumn('flast_name')"
                  >
                    <DocumentCopy />
                  </el-icon>
                </div>
              </template>
              <template #default="scope">
                <el-tooltip
                  placement="top"
                  :show-after="300"
                  effect="dark"
                >
                  <template #content>
                    <div class="tooltip-content">
                      <div class="tooltip-line">
                        <span class="tooltip-label">最后修改人:</span>
                        <span class="tooltip-value">{{ scope.row.flast_name }}</span>
                        <el-icon
                          class="copy-icon tooltip-copy"
                          @click.stop="copyCell(scope.row.flast_name)"
                        >
                          <DocumentCopy />
                        </el-icon>
                      </div>
                    </div>
                  </template>
                  <div class="cell-content" @mouseenter="hoverCell = `${scope.$index}-flast_name`" @mouseleave="hoverCell = ''">
                    <span>{{ scope.row.flast_name }}</span>
                    <el-icon 
                      v-show="hoverCell === `${scope.$index}-flast_name` && scope.row.flast_name" 
                      class="copy-icon cell-copy" 
                      @click.stop="copyCell(scope.row.flast_name)"
                    >
                      <DocumentCopy />
                    </el-icon>
                  </div>
                </el-tooltip>
              </template>
            </el-table-column>
          </el-table>

          <!-- 分页（按用途/按节点查询） -->
          <div v-if="isPagedResult" class="pagination-wrapper">
            <el-pagination
              v-model:current-page="page"
              v-model:page-size="pageSize"
              :total="total"
              :page-sizes="pageSizes"
              layout="total, sizes, prev, pager, next, jumper"
              @size-change="handlePageChange"
              @current-change="handlePageChange"
            />
          </div>
        </div>

        <el-empty v-if="hasQueried && tableData.length === 0" description="未查询到数据" />
      </div>
    </el-card>

    <!-- 添加到Hosts对话框 -->
    <el-dialog
      v-model="hostsDialogVisible"
      title="添加到Hosts"
      width="600px"
      :close-on-click-modal="false"
    >
      <el-form label-width="100px">
        <el-form-item label="远程主机" required>
          <el-select
            v-model="hostsForm.host_id"
            placeholder="请选择远程主机"
            filterable
            clearable
            style="width: 100%;"
            :loading="hostsLoading"
          >
            <el-option
              v-for="host in remoteHostsList"
              :key="host.id"
              :label="host.remark || host.host"
              :value="host.id"
            >
              <span v-if="host.remark">{{ host.remark }} | </span>
              <span style="color: #999; font-size: 12px;">{{ host.host }}</span>
            </el-option>
          </el-select>
        </el-form-item>

        <el-form-item label="基础域名">
          <el-input
            v-model="hostsForm.baseDomain"
            placeholder="如: example.com"
            clearable
          />
        </el-form-item>

        <el-form-item label="配置内容" required>
          <el-input
            v-model="hostsForm.configText"
            type="textarea"
            :rows="8"
            placeholder="每行格式：IP 主机名"
          />
          <div class="dialog-tip">
            从勾选记录自动填充，可手动编辑修改，每行格式：IP 主机名
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="hostsDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitToHosts" :loading="hostsSubmitting">
          添加
        </el-button>
      </template>
    </el-dialog>

    <!-- Hosts管理对话框（查找+删除） -->
    <el-dialog
      v-model="hostsManageDialogVisible"
      title="Hosts管理"
      width="750px"
      :close-on-click-modal="false"
    >
      <el-form label-width="100px">
        <el-form-item label="远程主机" required>
          <el-select
            v-model="hostsManageForm.host_id"
            placeholder="请选择远程主机"
            filterable
            clearable
            style="width: 100%;"
            :loading="hostsLoading"
          >
            <el-option
              v-for="host in remoteHostsList"
              :key="host.id"
              :label="host.remark || host.host"
              :value="host.id"
            >
              <span v-if="host.remark">{{ host.remark }} | </span>
              <span style="color: #999; font-size: 12px;">{{ host.host }}</span>
            </el-option>
          </el-select>
        </el-form-item>

        <el-form-item label="基础域名">
          <el-input
            v-model="hostsManageForm.baseDomain"
            placeholder="如: example.com"
            clearable
          />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="searchInHosts" :loading="hostsSearching">
            查找
          </el-button>
          <el-button
            type="danger"
            @click="deleteFromHosts"
            :loading="hostsDeleting"
            :disabled="hostsManageSelected.length === 0"
          >
            删除选中
          </el-button>
        </el-form-item>

        <el-form-item label="查找结果" v-if="hostsManageSearched">
          <el-table
            :data="hostsManageResults"
            max-height="350"
            style="width: 100%"
            @selection-change="handleHostsManageSelectionChange"
          >
            <el-table-column type="selection" width="45" />
            <el-table-column prop="ip" label="IP地址" min-width="130" />
            <el-table-column prop="hostname" label="主机名" min-width="130" />
          </el-table>
          <div v-if="hostsManageResults.length === 0" class="dialog-tip">
            没有找到匹配的Hosts记录
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="hostsManageDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- Ping拨测对话框 -->
    <el-dialog
      v-model="pingDialogVisible"
      title="Ping拨测"
      width="760px"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px">
        <el-form-item label="目标IP">
          <el-input
            v-model="pingForm.ipsText"
            type="textarea"
            :rows="4"
            placeholder="每行一个IPv4地址，最多50个"
          />
          <div class="dialog-tip">仅支持 IPv4，最多 50 个，服务端并发拨测，约 count+2 秒返回</div>
        </el-form-item>
        <el-form-item label="探测包数">
          <el-input-number v-model="pingForm.count" :min="1" :max="5" />
          <el-button type="primary" style="margin-left: 12px" :loading="pingLoading" @click="runPing">
            开始拨测
          </el-button>
        </el-form-item>
      </el-form>
      <el-table v-if="pingResults.length > 0 || pingLoading" v-loading="pingLoading" :data="pingResults" max-height="400" border>
        <el-table-column prop="ip" label="IP" min-width="130" />
        <el-table-column label="状态" width="90" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.reachable ? 'success' : 'danger'" size="small">
              {{ scope.row.reachable ? '可达' : '不可达' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="丢包率" width="90" align="center">
          <template #default="scope">{{ scope.row.packet_loss }}%</template>
        </el-table-column>
        <el-table-column label="RTT 最小/平均/最大 (ms)" min-width="190">
          <template #default="scope">
            <span v-if="scope.row.reachable">
              {{ scope.row.rtt_min_ms }} / {{ scope.row.rtt_avg_ms }} / {{ scope.row.rtt_max_ms }}
            </span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="error" label="错误" min-width="150" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.error || '-' }}</template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="pingDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- DNS解析检查对话框 -->
    <el-dialog
      v-model="dnsDialogVisible"
      title="DNS解析检查"
      width="820px"
      :close-on-click-modal="false"
    >
      <el-form label-width="90px">
        <el-form-item label="主机前缀">
          <el-input
            v-model="dnsForm.hostsText"
            type="textarea"
            :rows="4"
            placeholder="每行一个主机名前缀，最多100个"
          />
          <div class="dialog-tip">自动与基础域名拼接为完整域名后检查 A 记录</div>
        </el-form-item>
        <el-form-item label="基础域名">
          <el-input v-model="dnsForm.baseDomain" placeholder="留空表示主机名即完整域名；可填基础域名（如 example.com）" clearable />
        </el-form-item>
        <el-form-item label="DNS服务器">
          <el-input v-model="dnsForm.dnsServer" placeholder="留空默认 223.5.5.5；可填 system 或指定IP" clearable />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="dnsLoading" @click="runDnsCheck">
            开始检查
          </el-button>
          <span v-if="dnsResult && dnsResult.dns_server" class="dialog-tip" style="margin-left: 12px">
            实际使用：{{ dnsResult.dns_server }}
          </span>
        </el-form-item>
      </el-form>
      <el-table v-if="dnsResult || dnsLoading" v-loading="dnsLoading" :data="(dnsResult && dnsResult.results) || []" max-height="400" border>
        <el-table-column prop="host" label="主机" min-width="110" />
        <el-table-column prop="domain" label="完整域名" min-width="210" show-overflow-tooltip />
        <el-table-column label="解析" width="90" align="center">
          <template #default="scope">
            <el-tag :type="scope.row.resolved ? 'success' : 'info'" size="small">
              {{ scope.row.resolved ? '有解析' : '无解析' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="A记录" min-width="170" show-overflow-tooltip>
          <template #default="scope">{{ (scope.row.addresses || []).join(', ') || '-' }}</template>
        </el-table-column>
        <el-table-column prop="error" label="错误" min-width="120" show-overflow-tooltip>
          <template #default="scope">{{ scope.row.error || '-' }}</template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="dnsDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ArrowDown, ArrowRight, Download, DocumentCopy, InfoFilled, Plus, Search, Connection, Link } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import opApi from '@/services/opApi'
import hostsApi from '@/services/hostsApi'
import * as XLSX from 'xlsx'

const queryType = ref('hostnames')
const inputText = ref('')
const loading = ref(false)
const tableData = ref([])
const hasQueried = ref(false)
const hoverColumn = ref('')
const hoverCell = ref('')
const missingItems = ref([])

// 节点（机房）查询
const nodeList = ref([])
const nodesLoading = ref(false)
const selectedNodeId = ref(null)

// 分页（按用途/按节点查询）
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
// 当前结果集对应的查询方式（用于判断是否显示分页）
const resultQueryType = ref('')
const isPagedResult = computed(() => ['keywords', 'node'].includes(resultQueryType.value))
// by-node 接口 page_size 上限 50，by-desc 上限 100
const pageSizes = computed(() => (resultQueryType.value === 'node' ? [20, 50] : [20, 50, 100]))

// 节点按类型分组展示
const groupedNodes = computed(() => {
  const map = new Map()
  for (const n of nodeList.value) {
    const key = n.ftype_name || '其他'
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(n)
  }
  return [...map.entries()].map(([label, children]) => ({ label, children }))
})

// 查询按钮禁用：节点查询需先选择节点；其他方式至少输入1项且不超上限（关键词50，其余100）
const queryButtonDisabled = computed(() => {
  if (queryType.value === 'node') return !selectedNodeId.value
  if (itemCount.value === 0) return true
  const limit = queryType.value === 'keywords' ? 50 : 100
  return itemCount.value > limit
})

// 查询条件区域折叠状态
const searchCollapsed = ref(false)
const toggleSearchCollapse = () => {
  searchCollapsed.value = !searchCollapsed.value
}

// 查询后是否自动折叠查询条件（用户偏好，持久化到 localStorage，刷新不丢失，默认不折叠）
const AUTO_COLLAPSE_STORAGE_KEY = 'op-query-auto-collapse'
const autoCollapse = ref(localStorage.getItem(AUTO_COLLAPSE_STORAGE_KEY) === '1')
watch(autoCollapse, (val) => {
  localStorage.setItem(AUTO_COLLAPSE_STORAGE_KEY, val ? '1' : '0')
})

// 格式化IPv6地址数组为字符串
const formatIpv6 = (val) => {
  if (!val || !Array.isArray(val) || val.length === 0) return ''
  return val.join(', ')
}

const placeholderText = computed(() => {
  switch (queryType.value) {
    case 'hostnames':
      return '请输入主机名，用逗号或换行符分隔\n例如：\nhost001\nhost002\nhost003'
    case 'series':
      return '请输入设备编号，用逗号或换行符分隔\n例如：\ni-example0000000001\ni-example0000000002\ni-example0000000003'
    case 'public_ips':
      return '请输入公网IP，用逗号或换行符分隔\n例如：\n203.0.113.10\n203.0.113.11\n198.51.100.20'
    case 'ipv6_addresses':
      return '请输入IPv6地址，用逗号或换行符分隔\n例如：\n2001:db8::1\nfe80::1'
    case 'keywords':
      return '请输入关键词进行模糊搜索，用逗号或换行符分隔\n例如：\ndatabase\ncache\nweb'
    default:
      return ''
  }
})

const itemCount = computed(() => {
  if (!inputText.value.trim()) return 0
  return inputText.value.split('\n').filter(line => line.trim()).length
})

const clearResults = () => {
  tableData.value = []
  hasQueried.value = false
  missingItems.value = []
  total.value = 0
  page.value = 1
  resultQueryType.value = ''
}

// 切换查询方式：清空结果；按节点查询时按需加载节点列表
const onQueryTypeChange = () => {
  clearResults()
  if (queryType.value === 'node' && nodeList.value.length === 0) {
    fetchNodes()
  }
}

// 选中节点后直接查询，无需再点查询按钮
const onNodeChange = (val) => {
  if (!val) return
  page.value = 1
  doQuery()
}

// 分页切换页码/页大小后重新查询（不重复弹成功提示）
const handlePageChange = () => {
  doQuery(true)
}

const handleQuery = async () => {
  page.value = 1
  await doQuery()
}

const doQuery = async (quiet = false) => {
  if (queryButtonDisabled.value) {
    if (!quiet) ElMessage.warning(queryType.value === 'node' ? '请选择节点' : '请输入查询内容')
    return
  }

  const isPaged = ['keywords', 'node'].includes(queryType.value)
  const limit = queryType.value === 'keywords' ? 50 : 100
  let items = []
  if (queryType.value !== 'node') {
    items = inputText.value
      .split(/[\n,，\s]+/)
      .map(line => line.trim())
      .filter(line => line)

    if (items.length > limit) {
      ElMessage.warning(`最多支持${limit}个查询项`)
      return
    }
    if (queryType.value === 'keywords' && items.some(k => k.length < 2)) {
      ElMessage.warning('关键词至少需要2个字符')
      return
    }
  }

  loading.value = true
  hasQueried.value = true

  try {
    let response
    switch (queryType.value) {
      case 'hostnames':
        response = await opApi.getHostsByNames({ hostnames: items })
        break
      case 'series':
        response = await opApi.getHostsBySeries({ series_list: items })
        break
      case 'public_ips':
        response = await opApi.getHostsByPublicIps({ public_ips: items })
        break
      case 'ipv6_addresses':
        response = await opApi.getHostsByIpv6({ ipv6_addresses: items })
        break
      case 'keywords':
        response = await opApi.getHostsByKeywords({ keywords: items, page: page.value, per_page: pageSize.value })
        break
      case 'node':
        response = await opApi.getHostsByNode({ node_id: selectedNodeId.value, page: page.value, per_page: pageSize.value })
        break
      default:
        ElMessage.error('未知查询类型')
        return
    }

    if (response.code === 'success' || response.data) {
      // 分页接口结构：data: { items: [...], pagination: { page, per_page, total, total_pages } }；
      // 其他接口直接返回数组。统一提取出列表
      let resultList
      let resultTotal
      if (isPaged && response.data && !Array.isArray(response.data)) {
        resultList = response.data.items || response.data.data || response.data.list || response.data.records || response.data.rows || []
        resultTotal = response.data.pagination?.total ?? response.data.total ?? resultList.length
      } else {
        resultList = Array.isArray(response.data) ? response.data : []
        resultTotal = resultList.length
      }
      tableData.value = resultList
      total.value = resultTotal
      resultQueryType.value = queryType.value

      // 模糊搜索/分页查询不计算未查询到的项
      if (isPaged) {
        missingItems.value = []
      } else {
        missingItems.value = calculateMissingItems(items, tableData.value, queryType.value)
      }

      if (tableData.value.length === 0) {
        if (!quiet) ElMessage.info('未查询到匹配的数据')
      } else {
        // 用户勾选了「查询后自动折叠」时才收起查询条件区域，让表格展示更多
        if (autoCollapse.value) searchCollapsed.value = true
        if (quiet) {
          // 翻页静默刷新，不弹提示
        } else if (missingItems.value.length > 0) {
          ElMessage.warning(`查询成功，共 ${tableData.value.length} 条数据，有 ${missingItems.value.length} 项未查询到`)
        } else if (isPaged) {
          ElMessage.success(`查询成功，共匹配 ${resultTotal} 条数据`)
        } else {
          ElMessage.success(`查询成功，共 ${tableData.value.length} 条数据`)
        }
      }
    } else {
      ElMessage.error(response.message || '查询失败')
      tableData.value = []
      missingItems.value = []
      total.value = 0
    }
  } catch (error) {
    console.error('查询失败:', error)
    ElMessage.error(error.response?.data?.message || '查询失败')
    tableData.value = []
    missingItems.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

// 计算未查询到的项
const calculateMissingItems = (inputItems, results, type) => {
    const FIELD_MAP = {
        hostnames: 'fhost_name',
        series: 'fseries',
        public_ips: 'fwide_ip',
        ipv6_addresses: 'fipv6_address'
    };
    const targetField = FIELD_MAP[type]
    if (!targetField) return []

    // 入参容错，防止非数组、null、undefined报错
    const safeInput = Array.isArray(inputItems) ? inputItems : []
    const safeResult = Array.isArray(results) ? results : []

    // 直接收集原始字段值，不做trim，原样保存
    const sourceList = []
    for (const item of safeResult) {
        const val = item?.[targetField];
        // 仅过滤 null/undefined，空字符串保留
        if (val !== null && val !== undefined) {
            sourceList.push(String(val))
        }
    }

    // 过滤缺失项：输入值不在任意结果字符串内，则缺失
    return safeInput.filter(inputVal => {
        const str = String(inputVal)
        // 只要任意结果包含当前输入，就不算缺失
        const existed = sourceList.some(text => text.includes(str))
        return !existed
    })
}

const handleClear = () => {
  inputText.value = ''
  tableData.value = []
  hasQueried.value = false
  missingItems.value = []
  total.value = 0
  page.value = 1
  resultQueryType.value = ''
}

const copyColumn = async (columnKey) => {
  const values = tableData.value
    .map(item => {
      const val = item[columnKey]
      if (columnKey === 'fipv6_address') return formatIpv6(val)
      return val
    })
    .filter(value => value)
    .join('\n')
  
  if (!values) {
    ElMessage.warning('该列没有可复制的数据')
    return
  }
  
  try {
    await navigator.clipboard.writeText(values)
    ElMessage.success('复制成功')
  } catch (err) {
    const textarea = document.createElement('textarea')
    textarea.value = values
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success('复制成功')
  }
}

const copyCell = async (value) => {
  if (!value) {
    ElMessage.warning('没有可复制的数据')
    return
  }

  try {
    await navigator.clipboard.writeText(value)
    ElMessage.success('复制成功')
  } catch (err) {
    const textarea = document.createElement('textarea')
    textarea.value = value
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success('复制成功')
  }
}

// 一键复制：有勾选复制勾选的，否则复制全部；排除最后修改人
const copySelectedOrAll = async () => {
  const rows = selectedQueryRows.value.length > 0 ? selectedQueryRows.value : tableData.value
  if (rows.length === 0) {
    ElMessage.warning('没有可复制的数据')
    return
  }

  const headers = ['主机名', '描述', '公网IP', 'IPv6', '内网IP', '设备编号', '分组名称', '业务线', '资源类型', '操作系统', '节点/机房']
  const keys = ['fhost_name', 'fdesc', 'fwide_ip', 'fipv6_address', 'flan_ip', 'fseries', 'f_group_name', 'f_workline_name', 'f_device_type_name', 'f_os_name', 'f_node_name']

  const lines = [headers.join('\t')]
  for (const row of rows) {
    const values = keys.map(k => {
      const val = row[k]
      if (k === 'fipv6_address') return formatIpv6(val)
      return val || ''
    })
    lines.push(values.join('\t'))
  }

  const text = lines.join('\n')
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success(`已复制 ${rows.length} 条数据`)
  } catch (err) {
    const textarea = document.createElement('textarea')
    textarea.value = text
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
    ElMessage.success(`已复制 ${rows.length} 条数据`)
  }
}

const exportToExcel = () => {
  if (tableData.value.length === 0) {
    ElMessage.warning('没有数据可以导出')
    return
  }

  const sourceData = selectedQueryRows.value.length > 0 ? selectedQueryRows.value : tableData.value

  const exportData = sourceData.map((item, index) => ({
    '序号': index + 1,
    '主机名': item.fhost_name || '',
    '设备编号': item.fseries || '',
    '主机别名': item.fhost_alias || '',
    '公网IP': item.fwide_ip || '',
    'IPv6': formatIpv6(item.fipv6_address),
    '内网IP': item.flan_ip || '',
    '分组': item.f_group_name || '',
    '业务线': item.f_workline_name || '',
    '资源类型': item.f_device_type_name || '',
    '资源大类': item.f_resource_type_name || '',
    '操作系统': item.f_os_name || '',
    '节点/机房': item.f_node_name || '',
    '状态': item.fstatus === 1 ? '正常' : '异常',
    '运行状态': item.frun_status === 0 ? '运行中' : '已停止',
    '描述': item.fdesc || '',
    '位置': item.fposition || '',
    '标签': item.ftag || '',
    '最后修改人': item.flast_name || ''
  }))

  const worksheet = XLSX.utils.json_to_sheet(exportData)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'OP查询结果')

  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  const fileName = `op_batch_query_${year}${month}${day}${hours}${minutes}.xlsx`
  XLSX.writeFile(workbook, fileName)
  ElMessage.success('导出成功')
}

// ========== 添加到Hosts功能 ==========
const hostsDialogVisible = ref(false)
const hostsLoading = ref(false)
const hostsSubmitting = ref(false)
const remoteHostsList = ref([])
const queryTableRef = ref(null)

const hostsForm = ref({
  host_id: null,
  configText: '',
  // 基础域名不预设固定值：留空表示主机名即完整域名
  baseDomain: ''
})

// 外层查询结果表格勾选的行
const selectedQueryRows = ref([])

const handleQuerySelectionChange = (selection) => {
  selectedQueryRows.value = selection
}

// 打开对话框：获取远程主机列表，自动填充勾选内容
const openHostsDialog = async () => {
  if (selectedQueryRows.value.length === 0) {
    ElMessage.warning('请先在查询结果中勾选要添加的记录')
    return
  }
  // 从勾选行自动填充配置内容：每行 IP 主机名
  hostsForm.value.configText = selectedQueryRows.value
    .map(row => {
      const firstIp = (row.fwide_ip || '').split(/\s+/)[0]
      return `${firstIp} ${row.fhost_name}`
    })
    .join('\n')
  hostsForm.value.host_id = null
  hostsDialogVisible.value = true
  hostsLoading.value = true
  try {
    const response = await hostsApi.getRemoteHosts({
      page: 1,
      per_page: 1000
    })
    if (response.code === 'success' && response.data?.items) {
      remoteHostsList.value = response.data.items
      if (remoteHostsList.value.length > 0) {
        hostsForm.value.host_id = remoteHostsList.value[0].id
      }
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取远程主机列表失败')
  } finally {
    hostsLoading.value = false
  }
}

// 提交添加到Hosts
const submitToHosts = async () => {
  if (!hostsForm.value.host_id) {
    ElMessage.warning('请选择远程主机')
    return
  }
  if (!hostsForm.value.configText.trim()) {
    ElMessage.warning('请输入配置内容')
    return
  }

  hostsSubmitting.value = true
  try {
    const response = await hostsApi.bulkAddHosts({
      host_id: hostsForm.value.host_id,
      raw_data: hostsForm.value.configText.trim(),
      base_domain: hostsForm.value.baseDomain
    })

    if (response.code === 'success') {
      const results = response.data?.results || []
      const successList = results.filter(r => r.status === 'success')
      const failedList = results.filter(r => r.status === 'failed')

      if (failedList.length === 0) {
        ElMessage.success(`添加成功，共 ${successList.length} 条`)
      } else if (successList.length === 0) {
        const details = failedList.map(f => `${f.hostname}(${f.ip}): ${f.reason}`).join('\n')
        ElMessage.error(`全部添加失败，共 ${failedList.length} 条`)
        console.error('添加失败详情:', details)
      } else {
        ElMessage.warning(`部分成功：成功 ${successList.length} 条，失败 ${failedList.length} 条`)
        const details = failedList.map(f => `${f.hostname}(${f.ip}): ${f.reason}`).join('\n')
        console.error('失败详情:', details)
      }
      hostsDialogVisible.value = false
    } else {
      ElMessage.error(response.message || '添加失败')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '添加到Hosts失败')
  } finally {
    hostsSubmitting.value = false
  }
}

// ========== Hosts管理（查找+删除） ==========
const hostsManageDialogVisible = ref(false)
const hostsSearching = ref(false)
const hostsDeleting = ref(false)
const hostsManageResults = ref([])
const hostsManageSelected = ref([])
const hostsManageSearched = ref(false)

const hostsManageForm = ref({
  host_id: null,
  // 基础域名不预设固定值：留空表示主机名即完整域名
  baseDomain: ''
})

const handleHostsManageSelectionChange = (selection) => {
  hostsManageSelected.value = selection
}

// 打开Hosts管理对话框
const openHostsManageDialog = async () => {
  if (selectedQueryRows.value.length === 0) {
    ElMessage.warning('请先在查询结果中勾选要管理的记录')
    return
  }
  hostsManageForm.value.host_id = null
  hostsManageForm.value.baseDomain = ''
  hostsManageResults.value = []
  hostsManageSelected.value = []
  hostsManageSearched.value = false
  hostsManageDialogVisible.value = true
  hostsLoading.value = true
  try {
    const response = await hostsApi.getRemoteHosts({
      page: 1,
      per_page: 1000
    })
    if (response.code === 'success' && response.data?.items) {
      remoteHostsList.value = response.data.items
      if (remoteHostsList.value.length > 0) {
        hostsManageForm.value.host_id = remoteHostsList.value[0].id
      }
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取远程主机列表失败')
  } finally {
    hostsLoading.value = false
  }
}

// 查找：用勾选行的IP去远程hosts里搜索
const searchInHosts = async () => {
  if (!hostsManageForm.value.host_id) {
    ElMessage.warning('请选择远程主机')
    return
  }

  hostsSearching.value = true
  try {
    // 从勾选行提取 IP + 主机名（每行可能含多个IP，全部展开）
    const queryEntries = selectedQueryRows.value.flatMap(row => {
      const ips = (row.fwide_ip || '').split(/\s+/).filter(Boolean)
      return ips.map(ip => ({ ip, hostname: row.fhost_name }))
    })

    // 调用 batchSearch 查找
    const response = await hostsApi.batchSearch({
      host_id: hostsManageForm.value.host_id,
      ip_list: queryEntries.map(e => e.ip),
      base_domain: hostsManageForm.value.baseDomain,
      page: 1,
      page_size: 1000
    })

    if (response.code === 'success' && response.data) {
      const foundRecords = response.data.records || []
      hostsManageSearched.value = true
      // 标记每条记录是否在hosts中
      const foundIps = new Set(foundRecords.map(r => r.ip))
      hostsManageResults.value = queryEntries.map(entry => ({
        ...entry,
        inHosts: foundIps.has(entry.ip)
      })).filter(entry => entry.inHosts) // 只显示已存在的
      const foundCount = hostsManageResults.value.length
      const notFoundCount = queryEntries.length - foundCount
      ElMessage.success(`查找完成：${foundCount} 条已存在，${notFoundCount} 条未找到`)
    } else {
      ElMessage.error(response.message || '查找失败')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '查找Hosts失败')
  } finally {
    hostsSearching.value = false
  }
}

// 删除选中的hosts记录
const deleteFromHosts = async () => {
  if (!hostsManageForm.value.host_id) {
    ElMessage.warning('请选择远程主机')
    return
  }
  const selected = hostsManageSelected.value
  if (selected.length === 0) return

  hostsDeleting.value = true
  try {
    // 未配置基础域名时主机名即完整域名，不要拼出结尾多余的点
    const base = hostsManageForm.value.baseDomain
    const rawData = selected
      .map(r => `${r.ip} ${base ? `${r.hostname}.${base}` : r.hostname}\n`)
      .join('')

    const response = await hostsApi.bulkDeleteHosts({
      host_id: hostsManageForm.value.host_id,
      raw_data: rawData,
      base_domain: ''
    })

    if (response.code === 'success') {
      ElMessage.success(`成功删除 ${selected.length} 条Hosts记录`)
      // 重新查找更新状态
      await searchInHosts()
    } else {
      ElMessage.error(response.message || '删除失败')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '删除Hosts失败')
  } finally {
    hostsDeleting.value = false
  }
}

// ========== 节点（机房）列表 ==========
const fetchNodes = async () => {
  nodesLoading.value = true
  try {
    const response = await opApi.getNodes()
    if (response.code === 'success') {
      nodeList.value = response.data || []
    } else {
      ElMessage.error(response.message || '获取节点列表失败')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || '获取节点列表失败')
  } finally {
    nodesLoading.value = false
  }
}

// ========== Ping拨测 ==========
const pingDialogVisible = ref(false)
const pingLoading = ref(false)
const pingResults = ref([])
const pingForm = ref({
  ipsText: '',
  count: 3
})

const IPV4_RE = /^(\d{1,3}\.){3}\d{1,3}$/

// 从结果行提取公网 IPv4（fwide_ip 空格分隔可能含多个），去重；仅拨测外网，不取内网 flan_ip
const extractIpv4FromRows = (rows) => {
  const ips = []
  for (const row of rows) {
    const candidates = (row.fwide_ip || '').split(/\s+/)
    for (const c of candidates) {
      const v = (c || '').trim()
      if (IPV4_RE.test(v) && !ips.includes(v)) ips.push(v)
    }
  }
  return ips
}

// 打开Ping拨测对话框：优先取勾选行，否则取全部结果，自动开始拨测
const openPingDialog = () => {
  const rows = selectedQueryRows.value.length > 0 ? selectedQueryRows.value : tableData.value
  const ips = extractIpv4FromRows(rows)
  if (ips.length === 0) {
    ElMessage.warning('所选数据没有可用的公网IPv4地址')
    return
  }
  if (ips.length > 50) {
    ElMessage.warning(`共提取到 ${ips.length} 个IP，最多支持50个，已截取前50个`)
  }
  pingForm.value.ipsText = ips.slice(0, 50).join('\n')
  pingResults.value = []
  pingDialogVisible.value = true
  runPing()
}

const runPing = async () => {
  const ips = [...new Set(
    pingForm.value.ipsText.split(/[\n,，\s]+/).map(s => s.trim()).filter(Boolean)
  )]
  if (ips.length === 0) {
    ElMessage.warning('请输入要拨测的IP')
    return
  }
  if (ips.length > 50) {
    ElMessage.warning('最多支持50个IP')
    return
  }

  pingLoading.value = true
  pingResults.value = []
  try {
    const response = await opApi.pingHosts({ ips, count: pingForm.value.count })
    if (response.code === 'success') {
      pingResults.value = response.data || []
      const reachableCount = pingResults.value.filter(r => r.reachable).length
      const errorCount = pingResults.value.filter(r => r.error).length
      if (errorCount > 0) {
        ElMessage.warning(`拨测完成：${reachableCount}/${pingResults.value.length} 可达，${errorCount} 条拨测出错`)
      } else {
        ElMessage.success(`拨测完成：${reachableCount}/${pingResults.value.length} 可达`)
      }
    } else {
      ElMessage.error(response.message || '拨测失败')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || 'Ping拨测失败')
  } finally {
    pingLoading.value = false
  }
}

// ========== DNS解析检查 ==========
const dnsDialogVisible = ref(false)
const dnsLoading = ref(false)
const dnsResult = ref(null)
const dnsForm = ref({
  hostsText: '',
  // 留空表示 hosts 已是完整域名（后端 base_domain 传空串即此语义）
  baseDomain: '',
  dnsServer: ''
})

// 打开DNS检查对话框：优先取勾选行主机名，否则取全部结果
const openDnsDialog = () => {
  const rows = selectedQueryRows.value.length > 0 ? selectedQueryRows.value : tableData.value
  const hosts = [...new Set(rows.map(r => r.fhost_name).filter(Boolean))]
  if (hosts.length === 0) {
    ElMessage.warning('所选数据没有主机名')
    return
  }
  dnsForm.value.hostsText = hosts.join('\n')
  dnsResult.value = null
  dnsDialogVisible.value = true
}

const runDnsCheck = async () => {
  const hosts = [...new Set(
    dnsForm.value.hostsText.split(/[\n,，\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean)
  )]
  if (hosts.length === 0) {
    ElMessage.warning('请输入主机名前缀')
    return
  }
  if (hosts.length > 100) {
    ElMessage.warning('最多支持100个主机名')
    return
  }

  dnsLoading.value = true
  try {
    const response = await opApi.dnsCheck({
      hosts,
      base_domain: dnsForm.value.baseDomain.trim(),
      dns_server: dnsForm.value.dnsServer.trim() || null
    })
    if (response.code === 'success') {
      dnsResult.value = response.data
      const results = response.data?.results || []
      const resolvedCount = results.filter(r => r.resolved).length
      ElMessage.success(`检查完成：${resolvedCount}/${results.length} 个有解析`)
    } else {
      ElMessage.error(response.message || 'DNS检查失败')
    }
  } catch (error) {
    ElMessage.error(error.response?.data?.message || 'DNS检查失败')
  } finally {
    dnsLoading.value = false
  }
}
</script>

<style scoped>
.op-query-container {
  padding: 8px;
  height: calc(100vh - 40px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.box-card {
  width: 100%;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.box-card :deep(.el-card__body) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;  /* 卡片body不滚动，滚动只在表格区域 */
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 18px;
  font-weight: bold;
}

.card-content {
  padding: 10px;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.search-card {
  margin-bottom: 20px;
  flex-shrink: 0;
  transition: margin-bottom 0.2s ease;
}

.search-card.search-card-collapsed {
  margin-bottom: 8px;
}

.search-card.search-card-collapsed :deep(.el-card__body) {
  padding: 0 !important;
}

/* 查询条件卡片折叠头部 */
.search-card-header {
  display: flex;
  align-items: center;
  cursor: pointer;
  user-select: none;
}

.search-card-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-card-header-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  cursor: default;
}

.search-card-header:hover .collapse-title {
  color: #409EFF;
}

.collapse-icon {
  font-size: 14px;
  color: #909399;
  transition: transform 0.2s ease;
}

.collapse-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  transition: color 0.2s ease;
}

.collapse-summary-tag {
  margin-left: 4px;
}

.query-type-label {
  display: flex;
  align-items: center;
  gap: 6px;
}

.info-icon {
  color: #409EFF;
  font-size: 14px;
  cursor: pointer;
}

.query-type-block {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  justify-content: space-between;
}

.query-options-vertical {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
  flex: 1;
}

.query-type-label {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}

.query-options-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px 16px;
  flex: 1;
  align-content: start;
}

.query-options-grid .el-radio {
  margin-right: 0;
  height: auto;
  white-space: nowrap;
}

.query-buttons {
  margin-top: 16px;
  display: flex;
  gap: 12px;
}

/* 右列 textarea 撑满到与左列按钮齐平 */
.input-form-item {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.input-form-item :deep(.el-form-item__content) {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.input-textarea-fill {
  flex: 1;
}

.input-textarea-fill :deep(.el-textarea),
.input-textarea-fill :deep(.el-textarea__inner) {
  height: 100% !important;
  min-height: 120px !important;
}

.input-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 8px;
}

.error-text {
  color: #f56c6c;
}

.result-section {
  margin-top: 20px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.result-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  font-size: 16px;
  font-weight: 500;
}

.result-actions {
  display: flex;
  gap: 8px;
}

.dialog-tip {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.missing-alert {
  margin-bottom: 16px;
}

.missing-items {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.missing-tag {
  margin: 0;
}

/* 确保排序图标和标题在同一行 */
.el-table__header-wrapper .el-table__header th {
  white-space: nowrap !important;
}

.el-table__header-wrapper .el-table__header th .cell {
  display: inline-flex !important;
  align-items: center !important;
  gap: 8px !important;
  white-space: nowrap !important;
  width: auto !important;
  min-width: 0 !important;
  max-width: none !important;
}

.el-table__header-wrapper .el-table__header th .cell > * {
  display: inline-block !important;
  vertical-align: middle !important;
}

.column-header {
  display: inline-flex !important;
  align-items: center !important;
  gap: 8px !important;
  cursor: pointer !important;
  white-space: nowrap !important;
  flex: none !important;
}

.copy-icon {
  font-size: 14px;
  color: #909399;
  cursor: pointer;
  transition: all 0.2s ease;
  display: inline-block !important;
  vertical-align: middle !important;
  margin: 0 !important;
}

/* 列头复制按钮 - 悬停显示 */
.column-header .copy-icon {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
}

.column-header:hover .copy-icon {
  opacity: 1;
  visibility: visible;
}

/* 单元格复制按钮 - 由v-show控制 */
.cell-copy {
  font-size: 12px;
  flex-shrink: 0;
}

/* 单元格复制按钮 - 悬停显示 */
.cell-content {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  position: relative;
}

.cell-content .cell-copy {
  opacity: 0;
  visibility: hidden;
  transition: all 0.2s ease;
  flex-shrink: 0;
  font-size: 12px;
}

.cell-content:hover .cell-copy {
  opacity: 1;
  visibility: visible;
}

.copy-icon:hover {
  color: #409eff;
  transform: scale(1.2);
}

/* 强制排序图标在同一行 */
.el-table__sort-icon {
  display: inline-block !important;
  vertical-align: middle !important;
  margin-left: 4px !important;
  margin-top: 0 !important;
  height: 16px !important;
  line-height: 16px !important;
  padding: 0 !important;
  box-sizing: border-box !important;
}

/* 确保整个表头单元格不换行 */
.el-table th {
  white-space: nowrap !important;
}

.tooltip-content {
  padding: 4px 0;
}

.tooltip-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
}

.tooltip-label {
  color: #a0cfff;
  flex-shrink: 0;
}

.tooltip-value {
  color: #fff;
  word-break: break-all;
}

.tooltip-copy {
  color: #a0cfff;
  flex-shrink: 0;
}

.tooltip-copy:hover {
  color: #409EFF;
}

:deep(.no-border-table) {
  border: none !important;
}

:deep(.no-border-table .el-table__inner-wrapper::before),
:deep(.no-border-table .el-table__inner-wrapper::after) {
  display: none !important;
}

:deep(.no-border-table .el-table__border-left-patch),
:deep(.no-border-table .el-table__border-right-patch) {
  display: none !important;
}

:deep(.no-border-table.el-table--border .el-table__body-wrapper .el-table__cell) {
  border-right: none !important;
  border-bottom: none !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper .el-table__cell) {
  border-right: none !important;
  border-bottom: none !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell) {
  border-right: 1px solid #ebeef5 !important;
}

:deep(.no-border-table.el-table--border .el-table__header-wrapper:hover .el-table__cell:last-child) {
  border-right: none !important;
}

/* 分页区域 */
.pagination-wrapper {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
  flex-shrink: 0;
}

/* 节点选择器选项右侧类型标签 */
.node-option-type {
  float: right;
  color: #909399;
  font-size: 12px;
}
</style>
