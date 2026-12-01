<template>
  <div class="group-management-container">
    <el-card class="box-card">
      <template #header>
        <div class="card-header">
          <!-- <span>分组管理</span> -->
          <div class="header-buttons">
            <el-dropdown>
              <el-button 
                type="success" 
                :loading="exporting"
              >
                <el-icon><Download /></el-icon>
                导出Excel
                <el-icon class="el-icon--right"><arrow-down /></el-icon>
              </el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item @click="exportCurrentPage">
                    <el-icon><Document /></el-icon>
                    导出当前页
                  </el-dropdown-item>
                  <el-dropdown-item @click="exportAllData" :disabled="total === 0">
                    <el-icon><FolderOpened /></el-icon>
                    导出全部数据
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-button type="primary" @click="showAddDialog">添加分组</el-button>
          </div>
        </div>
      </template>
      
      <!-- 搜索区域 -->
      <div class="search-area" style="margin-bottom: 20px;">
        <el-input 
          v-model="searchKeyword" 
          placeholder="搜索分组ID" 
          style="width: 300px; margin-right: 10px;"
          clearable
          @clear="handleSearch"
          @input="debounceSearch"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button type="primary" @click="handleSearch">搜索</el-button>
      </div>

      <!-- 分组表格 -->
      <el-table 
        v-loading="loading" 
        :data="groups" 
        style="width: 100%"
        empty-text="暂无数据"
      >
        <el-table-column prop="gid" label="ID" width="80" />
        <el-table-column prop="op_group" label="分组名" />
        <el-table-column prop="owner" label="分组运维" />
        <el-table-column label="操作" width="200">
          <template #default="{ row }">
            <el-button size="small" type="primary" @click="handleEdit(row)">编辑</el-button>
            <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <!-- 分页 -->
      <div class="pagination" style="margin-top: 20px; text-align: right;">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>

    <!-- 添加/编辑分组对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="dialogMode === 'add' ? '添加分组' : '编辑分组'"
      width="500px"
      @close="resetForm"
    >
      <el-form
        ref="groupFormRef"
        :model="groupForm"
        :rules="formRules"
        label-width="100px"
      >
        <el-form-item label="分组ID" prop="gid" v-if="dialogMode === 'add'">
          <el-input v-model="groupForm.gid" placeholder="请输入分组ID" />
        </el-form-item>
        <el-form-item label="分组名" prop="op_group">
          <el-input v-model="groupForm.op_group" placeholder="请输入分组名" />
        </el-form-item>
        <el-form-item label="分组运维" prop="owner">
          <el-input v-model="groupForm.owner" placeholder="请输入运维人员" />
        </el-form-item>
      </el-form>
      
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" @click="handleSubmit" :loading="submitting">
            {{ dialogMode === 'add' ? '添加' : '更新' }}
          </el-button>
        </span>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Download, ArrowDown, Document, FolderOpened } from '@element-plus/icons-vue'
import * as XLSX from 'xlsx'
import { saveAs } from 'file-saver'
import groupApi from '../services/groupApi'



// 响应式数据
const groups = ref([])
const loading = ref(false)
const total = ref(0)
const currentPage = ref(1)
const pageSize = ref(20)
const searchKeyword = ref('')

// 导出相关
const exporting = ref(false)

// 对话框相关
const dialogVisible = ref(false)
const dialogMode = ref('add') // 'add' 或 'edit'
const submitting = ref(false)
const groupFormRef = ref(null)

// 表单数据
const groupForm = reactive({
  op_group: '',
  owner: ''
})

// 表单验证规则
const formRules = {
  gid: [
    { required: true, message: '请输入分组ID', trigger: 'blur' },
    { min: 1, max: 50, message: '分组ID长度在 1 到 50 个字符', trigger: 'blur' }
  ],
  op_group: [
    { required: true, message: '请输入分组名', trigger: 'blur' },
    { min: 1, max: 50, message: '分组名长度在 1 到 50 个字符', trigger: 'blur' }
  ],
  owner: [
    { required: true, message: '请输入运维人员', trigger: 'blur' },
    { min: 1, max: 30, message: '运维人员姓名长度在 1 到 30 个字符', trigger: 'blur' }
  ]
}


// 防抖搜索
let searchTimer = null

// 方法
const fetchGroups = async () => {
  loading.value = true
  try {
    const params = {
      page: currentPage.value,
      page_size: pageSize.value
    }
    
    if (searchKeyword.value.trim()) {
      params.gid = searchKeyword.value.trim()
      const res = await groupApi.getGroupById(params)

      groups.value = [res.data] || []
      total.value = 1 || 0
    } else {
      const response = await groupApi.getGroups(params)
      
      groups.value = response.data.oper_groups || []
      total.value = response.data.total || 0
    }
    
    
  } catch (error) {
    if (error.response?.data?.code === "Not_Found") {
      ElMessage.warning('分组不存在')
    } else {
      console.error('获取分组列表失败:', error)
      ElMessage.error('获取分组列表失败')
    }
  } finally {
    loading.value = false
  }
}

const handleSizeChange = (newSize) => {
  pageSize.value = newSize
  currentPage.value = 1
  fetchGroups()
}

const handleCurrentChange = (newPage) => {
  currentPage.value = newPage
  fetchGroups()
}

const handleSearch = () => {
  console.log('searchKeyword.value', searchKeyword.value)
  currentPage.value = 1
  fetchGroups()
}

const debounceSearch = () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    handleSearch()
  }, 500)
}

const showAddDialog = () => {
  dialogMode.value = 'add'
  resetForm()
  dialogVisible.value = true
}

const handleEdit = (row) => {
  dialogMode.value = 'edit'
  groupForm.gid = row.gid
  groupForm.op_group = row.op_group
  groupForm.owner = row.owner
  dialogVisible.value = true
}

const handleDelete = async (row) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除分组 "${row.op_group}" 吗？`,  
      '确认删除',
      {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning',
      }
    )
    
    const response = await groupApi.deleteGroup(row.gid)
    
    if (response.code === 'success') {
      ElMessage.success('删除成功')
      fetchGroups()
    } else {
      ElMessage.error(response.message || '删除失败')
    }
  } catch (error) {
    if (error !== 'cancel') {
      if (error.response?.status === 401) {
        ElMessage.error('请重新登录')
      } else {
        console.error('删除分组失败:', error)
        ElMessage.error('删除分组失败')
      }
    }
  }
}

const handleSubmit = async () => {
  try {
    const valid = await groupFormRef.value.validate()
    if (!valid) return
    
    submitting.value = true
    
    if (dialogMode.value === 'add') {
      const response = await groupApi.createGroup({
        gid: groupForm.gid,
        op_group: groupForm.op_group,
        owner: groupForm.owner
      })
      
      if (response.code === 'success') {
        ElMessage.success('添加成功')
        dialogVisible.value = false
        fetchGroups()
      } else {
        ElMessage.error(response.message || '添加失败')
      }
    } else {
      const response = await groupApi.updateGroup(groupForm.gid, {
        op_group: groupForm.op_group,
        owner: groupForm.owner
      })
      
      if (response.code === 'success') {
        ElMessage.success('更新成功')
        dialogVisible.value = false
        fetchGroups()
      } else {
        ElMessage.error(response.message || '更新失败')
      }
    }
  } catch (error) {
    if (error.response?.data?.code === 'Conflict') {
      ElMessage.error('分组名已存在')
    } else {
      console.error('提交失败:', error)
      ElMessage.error('提交失败')
    }
  } finally {
    submitting.value = false
  }
}

const resetForm = () => {
  // console.log('groupForm1', groupForm)
  groupForm.op_group = ''
  groupForm.owner = ''
  groupForm.gid = ''
  // console.log('groupForm2', groupForm)
  if (groupFormRef.value) {
    groupFormRef.value.resetFields()
  }
}

// 导出Excel功能
const exportCurrentPage = async () => {
  if (groups.value.length === 0) {
    ElMessage.warning('当前页没有数据可以导出')
    return
  }

  exporting.value = true
  try {
    // 准备Excel数据
    const excelData = groups.value.map((group, index) => ({
      '序号': index + 1,
      '分组ID': group.gid || '',
      '分组名': group.op_group || '',
      '分组运维': group.owner || ''
    }))

    // 创建工作簿
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(excelData)

    // 设置列宽
    const colWidths = [
      { wch: 8 },  // 序号
      { wch: 12 }, // 分组ID
      { wch: 20 }, // 分组名
      { wch: 15 }  // 分组运维
    ]
    ws['!cols'] = colWidths

    // 添加工作表
    XLSX.utils.book_append_sheet(wb, ws, '分组管理')

    // 生成文件名
    const now = new Date()
    const fileName = `分组管理_当前页_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.xlsx`

    // 导出文件
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    const excelBlob = new Blob([excelBuffer], { type: 'application/octet-stream' })
    saveAs(excelBlob, fileName)

    ElMessage.success(`成功导出当前页 ${excelData.length} 条记录`)
  } catch (error) {
    console.error('导出Excel失败:', error)
    ElMessage.error('导出Excel失败')
  } finally {
    exporting.value = false
  }
}

const exportAllData = async () => {
  if (total.value === 0) {
    ElMessage.warning('没有数据可以导出')
    return
  }

  exporting.value = true
  try {
    // 计算需要获取的页数
    const allData = []
    const pageSize = 100 // 每次获取100条记录
    const totalPages = Math.ceil(total.value / pageSize)

    // 逐页获取所有数据
    for (let i = 1; i <= totalPages; i++) {
      const params = {
        page_size: pageSize,
        page: i
      }

      // 如果有搜索条件，添加搜索参数
      if (searchKeyword.value.trim()) {
        params.gid = searchKeyword.value.trim()
      }

      const response = await groupApi.getGroups(params)
      
      if (response.code === "success") {
        const pageData = response.data.oper_groups || []
        allData.push(...pageData)
      } else {
        console.error('获取数据失败:', response.message)
        ElMessage.error(`获取第 ${i + 1} 页数据失败: ${response.message}`)
        return
      }
    }

    if (allData.length === 0) {
      ElMessage.warning('没有数据可以导出')
      return
    }

    // 准备Excel数据
    const excelData = allData.map((group, index) => ({
      '序号': index + 1,
      '分组ID': group.gid || '',
      '分组名': group.op_group || '',
      '分组运维': group.owner || ''
    }))

    // 创建工作簿
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(excelData)

    // 设置列宽
    const colWidths = [
      { wch: 8 },  // 序号
      { wch: 12 }, // 分组ID
      { wch: 20 }, // 分组名
      { wch: 15 }  // 分组运维
    ]
    ws['!cols'] = colWidths

    // 添加工作表
    XLSX.utils.book_append_sheet(wb, ws, '分组管理')

    // 生成文件名
    const now = new Date()
    const searchSuffix = searchKeyword.value.trim() ? '_搜索结果' : ''
    const fileName = `分组管理_全部数据${searchSuffix}_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.xlsx`

    // 导出文件
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
    const excelBlob = new Blob([excelBuffer], { type: 'application/octet-stream' })
    saveAs(excelBlob, fileName)

    ElMessage.success(`成功导出全部数据 ${excelData.length} 条记录`)
  } catch (error) {
    console.error('导出Excel失败:', error)
    ElMessage.error('导出Excel失败')
  } finally {
    exporting.value = false
  }
}

// 生命周期钩子
onMounted(() => {
  fetchGroups()
  
  // 监听登录成功事件，重新获取数据
  window.addEventListener('login-success', handleLoginSuccess)
})

onBeforeUnmount(() => {
  // 移除登录成功事件监听
  window.removeEventListener('login-success', handleLoginSuccess)
})

// 处理登录成功事件
const handleLoginSuccess = () => {
  fetchGroups()
}
</script>

<style scoped>
.group-management-container {
  padding: 8px;
  min-height: calc(100vh - 40px);
}

.box-card {
  width: 100%;
  min-height: calc(100vh - 40px);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 16px;
  font-weight: bold;
}

.header-buttons {
  display: flex;
  gap: 10px;
  align-items: center;
}

.search-area {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 20px;
}

.el-table {
  max-height: calc(100vh - 300px);
  overflow-y: auto;
}

.pagination {
  margin-top: 20px;
  text-align: right;
  position: sticky;
  bottom: 0;
  background: white;
  padding: 10px 0;
}

.export-dropdown {
  margin-left: 10px;
}

.export-dropdown .el-dropdown-menu {
  min-width: 120px;
}

:deep(.el-card__header) {
  background-color: #fafafa;
  border-bottom: 1px solid #ebeef5;
  padding: 18px 20px;
}
</style>