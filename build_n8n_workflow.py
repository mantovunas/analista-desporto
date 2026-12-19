#!/usr/bin/env python3
import json

def build_workflow():
    workflow = {
        "name": "Radar do Golo - Backup Monitoring",
        "nodes": [],
        "connections": {},
        "active": False,
        "settings": {"executionOrder": "v1"},
        "versionId": "1",
        "pinData": {},
        "meta": {"templateCredsSetupCompleted": True}
    }

    # Add nodes
    workflow["nodes"].append({
        "parameters": {
            "httpMethod": "POST",
            "path": "backup-status",
            "responseMode": "onReceived",
            "responseData": {"options": {}}
        },
        "name": "Webhook - Backup Status",
        "type": "n8n-nodes-base.webhook",
        "typeVersion": 1.1,
        "position": [250, 300]
    })

    workflow["nodes"].append({
        "parameters": {
            "functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
                "options": {}
            },
            "name": "Formatar Mensagem",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [450, 300]
        })

    workflow["nodes"].append({
        "parameters": {
            "conditions": {
                "string": [
                    {
                        "value1": "={{ $json.status }}",
                        "operation": "notEqual",
                        "value2": "success"
                    }
                ]
            },
            "name": "Status != Success?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [650, 200]
        })

    workflow["nodes"].append({
        "parameters": {
            "conditions": {
                "string": [
                    {
                        "value1": "={{ $json.status }}",
                        "operation": "equal",
                        "value2": "success"
                    }
                ]
            },
            "name": "Status == Success?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [650, 400]
        })

    workflow["nodes"].append({
        "parameters": {
            "chatId": "={{ $credentials.telegramChatId }}",
            "text": "={{ $json.message }}",
            "parseMode": "Markdown",
            "disableNotification": False
        },
        "name": "Enviar Telegram (Erro)",
        "type": "n8n-nodes-base.telegram",
        "typeVersion": 1.1,
        "position": [850, 100],
        "credentials": {"telegramApi": "Telegram Bot"}
    })

    workflow["nodes"].append({
        "parameters": {
            "chatId": "={{ $credentials.telegramChatId }}",
            "text": "={{ $json.message }}",
            "parseMode": "Markdown",
            "disableNotification": True
        },
        "name": "Enviar Telegram (Sucesso)",
        "type": "n8n-nodes-base.telegram",
        "typeVersion": 1.1,
        "position": [850, 400],
        "credentials": {"telegramApi": "Telegram Bot"}
    })

    # Add remaining nodes (simplified for now)
    workflow["nodes"].append({
        "parameters": {
            "functionCode": "// Verificar backups recentes\nconst now = new Date();\nconst dayMs = 24 * 60 * 60 * 1000;\n\nconst lastBackup = new Date(now.getTime() - 2 * dayMs);\nconst hoursSinceBackup = (now - lastBackup) / (1000 * 60 * 60);\n\nif (hoursSinceBackup > 25) {\n  return [{ json: { alert: true, message: '🚨 BACKUP EM FALTA: Último backup há ' + Math.round(hoursSinceBackup) + 'h' } }];\n}\n\nreturn [{ json: { alert: false } }];",
                "options": {}
            },
            "name": "Verificar Backup Recente",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [250, 500]
        })

    workflow["nodes"].append({
        "parameters": {
            "conditions": {
                "boolean": [{"value1": "={{ $json.alert }}", "operation": "true"}]
            }
        },
        "name": "Backup em Falta?",
        "type": "n8n-nodes-base.if",
        "typeVersion": 1,
        "position": [450, 500]
    })

    workflow["nodes"].append({
        "parameters": {
            "chatId": "={{ $credentials.telegramChatId }}",
            "text": "={{ $json.message }}",
            "parseMode": "Markdown",
            "disableNotification": False
        },
        "name": "Alertar Backup em Falta",
        "type": "n8n-nodes-base.telegram",
        "typeVersion": 1.1,
        "position": [650, 500],
        "credentials": {"telegramApi": "Telegram Bot"}
    })

    # Connections
    workflow["connections"] = {
        "Webhook - Backup Status": {
            "main": [[{"node": "Formatar Mensagem", "type": "main", "index": 0}]]
        },
        "Formatar Mensagem": {
            "main": [
                [{"node": "Status != Success?", "type": "main", "index": 0}],
                [{"node": "Status == Success?", "type": "main", "index": 0}]
            ]
        },
        "Status != Success?": {
            "main": [[{"node": "Enviar Telegram (Erro)", "type": "main", "index": 0}]]
        },
        "Status == Success?": {
            "main": [[{"node": "Enviar Telegram (Sucesso)", "type": "main", "index": 0}]]
        }
    }

    return {
        "name": "Radar do Golo - Backup Monitoring",
        "nodes": workflow["nodes"],
        "connections": workflow["connections"],
        "active": False,
        "settings": {"executionOrder": "v1"},
        "versionId": "1",
        "pinData": {},
        "meta": {"templateCredsSetupCompleted": True}
    }

if __name__ == "__main__":
    workflow = build_workflow()
    with open('n8n/workflows/backup-monitoring.json', 'w', encoding='utf-8') as f:
        json.dump(workflow, f, indent=2, ensure_ascii=False)
    print('✅ Workflow written successfully!')
    print(f'Nodes: {len(workflow["nodes"])}')