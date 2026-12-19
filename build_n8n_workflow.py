#!/usr/bin/env python3
import json

# Create workflow step by step
nodes = []

# Node 1: Webhook
nodes.append({
    "parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}},
    "name": "Webhook - Backup Status",
    "type": "n8n-nodes-base.webhook",
    "typeVersion": 1.1,
    "position": [250, 300]
})

# Node 2: Formatar Mensagem
nodes.append({
    "parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
    "options": {}},
    "name": "Formatar Mensagem",
    "type": "n8n-nodes-base.function",
    "typeVersion": 1,
    "position": [450, 300]
})

# Node 3: Status != Success?
nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

# Node 4: Status == Success?
nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

# Node 5: Enviar Telegram (Erro)
nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

# Node 6: Enviar Telegram (Sucesso)
nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Build nodes list
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
    "options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Build nodes list
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
"options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Build nodes list
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
"options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow dict
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Add nodes
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
"options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow dict
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Add nodes
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
"options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow dict
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Add nodes
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
"options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow dict
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [],
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Add nodes
nodes = []

nodes.append({"parameters": {"httpMethod": "POST", "path": "backup-status", "responseMode": "onReceived", "responseData": {"options": {}}}, "name": "Webhook - Backup Status", "type": "n8n-nodes-base.webhook", "typeVersion": 1.1, "position": [250, 300]})

nodes.append({"parameters": {"functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
"options": {}}, "name": "Formatar Mensagem", "type": "n8n-nodes-base.function", "typeVersion": 1, "position": [450, 300]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "notEqual", "value2": "success"}]}}, "name": "Status != Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 200]})

nodes.append({"parameters": {"conditions": {"string": [{"value1": "={{ $json.status }}", "operation": "equal", "value2": "success"}]}}, "name": "Status == Success?", "type": "n8n-nodes-base.if", "typeVersion": 1, "position": [650, 400]})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": False}, "name": "Enviar Telegram (Erro)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 100], "credentials": {"telegramApi": "Telegram Bot"}})

nodes.append({"parameters": {"chatId": "={{ $credentials.telegramChatId }}", "text": "={{ $json.message }}", "parseMode": "Markdown", "disableNotification": True}, "name": "Enviar Telegram (Sucesso)", "type": "n8n-nodes-base.telegram", "typeVersion": 1.1, "position": [850, 400], "credentials": {"telegramApi": "Telegram Bot"}})

# Build workflow dict
workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": nodes,
    "connections": {
        "Webhook - Backup Status": {"main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]},
        "Formatar Mensagem": {"main": [[{"node": "Status != Success?", "type": "main", "index": 0}], [{"node": "Status == Success?", "type": "main", "index": 0}]]},
        "Status != Success?": {"main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]},
        "Status == Success?": {"main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]}
    },
    "active": False,
    "settings": {"executionOrder": "v1"},
    "versionId": "1",
    "pinData": {},
    "meta": {"templateCredsSetupCompleted": True}
}

# Set nodes
workflow["nodes"] = nodes

# Write to file
import json
with open("n8n/workflows/backup-monitoring.json", "w", encoding="utf-8") as f:
    json.dump(workflow, f, indent=2, ensure_ascii=False)

print("✅ Workflow written successfully!")
print("Nodes:", len(workflow["nodes"]))
print("Connections:", list(workflow["connections"].keys()))