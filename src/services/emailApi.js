import request from './api'

const emailApi = {
    getMailboxes: (params = {}) => {
        return request({
            url: '/mailboxes',
            method: 'get',
            params
        })
    },
    createMailbox: (data) => {
        return request({
            url: '/mailboxes',
            method: 'post',
            data
        })
    },
    updateMailbox: (id, data) => {
        return request({
            url: `/mailboxes/${id}`,
            method: 'put',
            data
        })
    },
    deleteMailbox: (id) => {
        return request({
            url: `/mailboxes/${id}`,
            method: 'delete'
        })
    },

    getNotificationBots: (params = {}) => {
        return request({
            url: '/notification-bots',
            method: 'get',
            params
        })
    },
    createNotificationBot: (data) => {
        return request({
            url: '/notification-bots',
            method: 'post',
            data
        })
    },
    updateNotificationBot: (id, data) => {
        return request({
            url: `/notification-bots/${id}`,
            method: 'put',
            data
        })
    },
    deleteNotificationBot: (id) => {
        return request({
            url: `/notification-bots/${id}`,
            method: 'delete'
        })
    },

    getForwardRules: (params = {}) => {
        return request({
            url: '/forward-rules',
            method: 'get',
            params
        })
    },
    createForwardRule: (data) => {
        return request({
            url: '/forward-rules',
            method: 'post',
            data
        })
    },
    updateForwardRule: (id, data) => {
        return request({
            url: `/forward-rules/${id}`,
            method: 'put',
            data
        })
    },
    deleteForwardRule: (id) => {
        return request({
            url: `/forward-rules/${id}`,
            method: 'delete'
        })
    },

    getShieldRules: (params = {}) => {
        return request({
            url: '/shield-rules',
            method: 'get',
            params
        })
    },
    createShieldRule: (data) => {
        return request({
            url: '/shield-rules',
            method: 'post',
            data
        })
    },
    updateShieldRule: (id, data) => {
        return request({
            url: `/shield-rules/${id}`,
            method: 'put',
            data
        })
    },
    deleteShieldRule: (id) => {
        return request({
            url: `/shield-rules/${id}`,
            method: 'delete'
        })
    },
    deleteExpiredRules: () => {
        return request({
            url: '/shield-rules/cleanup-expired',
            method: 'delete'
        })
    }
}

export default emailApi