#!/usr/bin/env python3
import json

workflow = {
    "name": "Radar do Golo - Backup Monitoring",
    "nodes": [
        {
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
        },
        {
            "parameters": {
                "functionCode": "const payload = $json;\nconst backupId = payload.backup_id;\nconst status = payload.status;\nconst timestamp = payload.timestamp_utc;\nconst duration = payload.duration_seconds;\nconst size = payload.size_bytes;\nconst components = payload.components;\nconst errors = payload.errors || [];\nconst warnings = payload.warnings || [];\n\nlet message = '📦 *Backup ' + status.toUpperCase() + '*\\n';\nmessage += '🆔 ' + backupId + '\\n';\nmessage += '⏱ ' + Math.round(duration/60) + 'm ' + Math.round(duration%60) + 's\\n';\nmessage += '📦 ' + Math.round(size/1024/1024*100)/100 + ' MB\\n\\n';\n\nmessage += '*Componentes:*\\n';\nfor (const [name, comp] of Object.entries(components)) {\n  const emoji = comp === 'success' ? '✅' : '❌';\n  message += emoji + ' ' + name + '\\n';\n}\n\nif (errors.length > 0) {\n  message += '\\n⚠️ *Erros:*\\n';\n  errors.forEach(e => message += '• ' + e + '\\n');\n}\n\nif (warnings.length > 0) {\n  message += '\\n⚠️ *Avisos:*\\n';\n  warnings.forEach(w => message += '• ' + w + '\\n');\n}\n\nmessage += '\\n🕐 ' + new Date(timestamp).toLocaleString('pt-PT', {timeZone: 'Europe/Lisbon'}) + ';\n\nreturn [{ json: { message, backupId, status, timestamp, duration, size, components, errors, warnings } }];",
                "options": {}
            },
            "name": "Formatar Mensagem",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [450, 300]
        },
        {
            "parameters": {
                "conditions": {
                    "string": [
                        {
                            "value1": "={{ $json.status }}",
                            "operation": "notEqual",
                            "value2": "success"
                        }
                    ]
                }
            },
            "name": "Status != Success?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [650, 200]
        },
        {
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
            "credentials": {
                "telegramApi": "Telegram Bot"
            }
        },
        {
            "parameters": {
                "conditions": {
                    "string": [
                        {
                            "value1": "={{ $json.status }}",
                            "operation": "equal",
                            "value2": "success"
                        }
                    ]
                }
            },
            "name": "Status == Success?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [650, 400]
        },
        {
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
            "credentials": {
                "telegramApi": "Telegram Bot"
            }
        },
        {
            "parameters": {
                "functionCode": "// Verificar backups recentes\nconst now = new Date();\nconst dayMs = 24 * 60 * 60 * 1000;\n\n// Simulação - em produção, consultar R2 ou DB\nconst lastBackup = new Date(now.getTime() - 2 * dayMs); // Simular backup há 2 dias\n\nconst hoursSinceBackup = (now - lastBackup) / (1000 * 60 * 60);\n\nif (hoursSinceBackup > 25) {\n  return [{ json: { alert: true, message: '🚨 BACKUP EM FALTA: Último backup há ' + Math.round(hoursSinceBackup) + 'h' } }];\n}\n\nreturn [{ json: { alert: false } }];",
                "options": {}
            },
            "name": "Verificar Backup Recente",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [250, 500]
        },
        {
            "parameters": {
                "conditions": {
                    "boolean": [
                        {
                            "value1": "={{ $json.alert }}",
                            "operation": "true"
                        }
                    ]
                }
            },
            "name": "Backup em Falta?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [450, 500]
        },
        {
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
            "credentials": {
                "telegramApi": "Telegram Bot"
            }
        },
        {
            "parameters": {
                "functionCode": "// Verificar tamanho do backup\nconst sizeMB = $json.size / 1024 / 1024;\nconst avgSizeMB = 50; // Tamanho médio esperado\n\nif (sizeMB < avgSizeMB * 0.5) {\n  return [{ json: { alert: true, message: '⚠️ BACKUP PEQUENO: ' + sizeMB.toFixed(1) + ' MB (esperado ~' + avgSizeMB + ' MB)' } }];\n}\n\nreturn [{ json: { alert: false } }];",
                "options": {}
            },
            "name": "Verificar Tamanho",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [250, 700]
        },
        {
            "parameters": {
                "conditions": {
                    "boolean": [
                        {
                            "value1": "={{ $json.alert }}",
                            "operation": "true"
                        }
                    ]
                }
            },
            "name": "Tamanho Anómalo?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [450, 700]
        },
        {
            "parameters": {
                "chatId": "={{ $credentials.telegramChatId }}",
                "text": "={{ $json.message }}",
                "parseMode": "Markdown",
                "disableNotification": False
            },
            "name": "Alertar Tamanho",
            "type": "n8n-nodes-base.telegram",
            "typeVersion": 1.1,
            "position": [650, 700],
            "credentials": {
                "telegramApi": "Telegram Bot"
            }
        },
        {
            "parameters": {
                "functionCode": "// Verificar componentes\nconst components = $json.components;\nconst failed = Object.entries(components).filter(([name, status]) => status !== 'success');\n\nif (failed.length > 0) {\n  return [{ json: { alert: true, message: '❌ COMPONENTES FALHARAM: ' + failed.map(([n]) => n).join(', ') } }];\n}\n\nreturn [{ json: { alert: false } }];",
                "options": {}
            },
            "name": "Verificar Componentes",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [250, 900]
        },
        {
            "parameters": {
                "conditions": {
                    "boolean": [
                        {
                            "value1": "={{ $json.alert }}",
                            "operation": "true"
                        }
                    ]
                }
            },
            "name": "Componentes Falharam?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [450, 900]
        },
        {
            "parameters": {
                "chatId": "={{ $credentials.telegramChatId }}",
                "text": "={{ $json.message }}",
                "parseMode": "Markdown",
                "disableNotification": False
            },
            "name": "Alertar Componentes",
            "type": "n8n-nodes-base.telegram",
            "typeVersion": 1.1,
            "position": [650, 900],
            "credentials": {
                "telegramApi": "Telegram Bot"
            }
        },
        {
            "parameters": {
                "cronExpression": "0 */6 * * *",
                "timezone": "Europe/Lisbon"
            },
            "name": "Verificação Periódica (6h)",
            "type": "n8n-nodes-base.cron",
            "typeVersion": 1.1,
            "position": [250, 1100]
        },
        {
            "parameters": {
                "functionCode": "// Verificação periódica de backups recentes\nconst now = new Date();\nconst dayMs = 24 * 60 * 60 * 1000;\n\n// Simulação:\nconst lastBackup = new Date(now.getTime() - 2 * dayMs);\nconst hoursSince = (now - lastBackup) / (1000 * 60 * 60);\n\nif (hoursSince > 25) {\n  return [{ json: { alert: true, message: '🚨 VERIFICAÇÃO PERIÓDICA: Último backup há ' + Math.round(hoursSince) + 'h' } }];\n}\n\nreturn [{ json: { alert: false } }];",
                "options": {}
            },
            "name": "Verificação Periódica (Função)",
            "type": "n8n-nodes-base.function",
            "typeVersion": 1,
            "position": [250, 1250]
        },
        {
            "parameters": {
                "conditions": {
                    "boolean": [
                        {
                            "value1": "={{ $json.alert }}",
                            "operation": "true"
                        }
                    ]
                }
            },
            "name": "Periódico - Backup em Falta?",
            "type": "n8n-nodes-base.if",
            "typeVersion": 1,
            "position": [450, 1250]
        },
        {
            "parameters": {
                "chatId": "={{ $credentials.telegramChatId }}",
                "text": "={{ $json.message }}",
                "parseMode": "Markdown",
                "disableNotification": False
            },
            "name": "Alertar Periódico",
            "type": "n8n-nodes-base.telegram",
            "typeVersion": 1.1,
            "position": [650, 1250],
            "credentials": {
                "telegramApi": "Telegram Bot"
            }
        }
    ],
    "connections": {
        "Webhook - Backup Status": {
            "main": [
                [
                    {
                        "node": "Formatar Mensagem",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Formatar Mensagem": {
            "main": [
                [
                    {
                        "node": "Status != Success?",
                        "type": "main",
                        "index": 0
                    },
                    {
                        "node": "Status == Success?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Status != Success?": {
            "main": [
                [
                    {
                        "node": "Enviar Telegram (Erro)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Status == Success?": {
            "main": [
                [
                    {
                        "node": "Enviar Telegram (Sucesso)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Backup Recente": {
            "main": [
                [
                    {
                        "node": "Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Backup em Falta",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Tamanho": {
            "main": [
                [
                    {
                        "node": "Tamanho Anómalo?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Tamanho Anómalo?": {
            "main": [
                [
                    {
                        "node": "Alertar Tamanho",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Componentes": {
            "main": [
                [
                    {
                        "node": "Componentes Falharam?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Componentes Falharam?": {
            "main": [
                [
                    {
                        "node": "Alertar Componentes",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Backup Recente": {
            "main": [
                [
                    {
                        "node": "Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Backup em Falta",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Tamanho": {
            "main": [
                [
                    {
                        "node": "Tamanho Anómalo?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Tamanho Anómalo?": {
            "main": [
                [
                    {
                        "node": "Alertar Tamanho",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Componentes": {
            "main": [
                [
                    {
                        "node": "Componentes Falharam?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Componentes Falharam?": {
            "main": [
                [
                    {
                        "node": "Alertar Componentes",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Backup Recente": {
            "main": [
                [
                    {
                        "node": "Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Backup em Falta",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Tamanho": {
            "main": [
                [
                    {
                        "node": "Tamanho Anómalo?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Tamanho Anómalo?": {
            "main": [
                [
                    {
                        "node": "Alertar Tamanho",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Componentes": {
            "main": [
                [
                    {
                        "node": "Componentes Falharam?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Componentes Falharam?": {
            "main": [
                [
                    {
                        "node": "Alertar Componentes",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Backup Recente": {
            "main": [
                [
                    {
                        "node": "Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Backup em Falta",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Tamanho": {
            "main": [
                [
                    {
                        "node": "Tamanho Anómalo?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Tamanho Anómalo?": {
            "main": [
                [
                    {
                        "node": "Alertar Tamanho",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Componentes": {
            "main": [
                [
                    {
                        "node": "Componentes Falharam?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Componentes Falharam?": {
            "main": [
                [
                    {
                        "node": "Alertar Componentes",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Backup Recente": {
            "main": [
                [
                    {
                        "node": "Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Backup em Falta",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Tamanho": {
            "main": [
                [
                    {
                        "node": "Tamanho Anómalo?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Tamanho Anómalo?": {
            "main": [
                [
                    {
                        "node": "Alertar Tamanho",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Componentes": {
            "main": [
                [
                    {
                        "node": "Componentes Falharam?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Componentes Falharam?": {
            "main": [
                [
                    {
                        "node": "Alertar Componentes",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Backup Recente": {
            "main": [
                [
                    {
                        "node": "Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Backup em Falta",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Tamanho": {
            "main": [
                [
                    {
                        "node": "Tamanho Anómalo?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Tamanho Anómalo?": {
            "main": [
                [
                    {
                        "node": "Alertar Tamanho",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificar Componentes": {
            "main": [
                [
                    {
                        "node": "Componentes Falharam?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Componentes Falharam?": {
            "main": [
                [
                    {
                        "node": "Alertar Componentes",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (6h)": {
            "main": [
                [
                    {
                        "node": "Verificação Periódica (Função)",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Verificação Periódica (Função)": {
            "main": [
                [
                    {
                        "node": "Periódico - Backup em Falta?",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        },
        "Periódico - Backup em Falta?": {
            "main": [
                [
                    {
                        "node": "Alertar Periódico",
                        "type": "main",
                        "index": 0
                    }
                ]
            }
        ],
        "active": False,
        "settings": {
            "executionOrder": "v1"
        },
        "versionId": "1",
        "pinData": {},
        "meta": {
            "templateCredsSetupCompleted": True
        }
    }

import json
with open('n8n/workflows/backup-monitoring.json', 'w', encoding='utf-8') as f:
    json.dump(workflow, f, indent=2, ensure_ascii=False)
print('✅ Written successfully!')