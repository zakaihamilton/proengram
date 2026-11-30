export interface OpenApiDocument {
  openapi: "3.1.0";
  info: { title: string; version: string; description: string };
  servers: Array<{ url: string; description: string }>;
  components: {
    securitySchemes: Record<string, Record<string, unknown>>;
    parameters: Record<string, Record<string, unknown>>;
    schemas: Record<string, Record<string, unknown>>;
  };
  paths: Record<string, Record<string, unknown>>;
}

const SPEC: OpenApiDocument = {
  "openapi": "3.1.0",
  "info": {
    "title": "ProEngram API",
    "version": "0.1.0",
    "description": "Company knowledge dashboard, sync webhooks, and remote MCP server API."
  },
  "servers": [
    {
      "url": "/",
      "description": "Current proengram host"
    }
  ],
  "components": {
    "securitySchemes": {
      "BearerAuth": {
        "type": "http",
        "scheme": "bearer",
        "bearerFormat": "JWT",
        "description": "Perminister session JWT or service API key."
      }
    },
    "parameters": {
      "XTraceId": {
        "name": "X-Trace-Id",
        "in": "header",
        "required": false,
        "description": "Optional cross-block correlation trace identifier.",
        "schema": {
          "type": "string",
          "maxLength": 128
        }
      },
      "IdempotencyKey": {
        "name": "Idempotency-Key",
        "in": "header",
        "required": false,
        "description": "Optional caller-supplied key to safely retry mutating requests without duplicating side effects.",
        "schema": {
          "type": "string",
          "minLength": 1,
          "maxLength": 255
        }
      }
    },
    "schemas": {
      "ErrorResponse": {
        "type": "object",
        "required": [
          "type",
          "title",
          "status",
          "retryable"
        ],
        "properties": {
          "type": {
            "type": "string",
            "description": "URI reference identifying the problem type (RFC 9457)."
          },
          "title": {
            "type": "string",
            "description": "Short, human-readable summary of the problem type."
          },
          "status": {
            "type": "integer",
            "description": "HTTP status code."
          },
          "detail": {
            "type": "string",
            "description": "Human-readable explanation specific to this occurrence."
          },
          "instance": {
            "type": "string",
            "description": "URI reference identifying the specific occurrence."
          },
          "retryable": {
            "type": "boolean",
            "description": "Whether the caller may safely retry the request."
          },
          "traceId": {
            "type": "string",
            "description": "Correlation trace ID (mirrors X-Trace-Id)."
          },
          "error": {
            "type": "string",
            "description": "Legacy/compact error message alias."
          }
        }
      },
      "GenericJsonObject": {
        "type": "object",
        "additionalProperties": true
      }
    }
  },
  "paths": {
    "/api/cron/github-reconcile": {
      "get": {
        "operationId": "getCronGithubreconcile",
        "summary": "GET /api/cron/github-reconcile",
        "tags": [
          "Cron"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/cron/github-sync": {
      "get": {
        "operationId": "getCronGithubsync",
        "summary": "GET /api/cron/github-sync",
        "tags": [
          "Cron"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/cron/google-drive-reconcile": {
      "get": {
        "operationId": "getCronGoogledrivereconcile",
        "summary": "GET /api/cron/google-drive-reconcile",
        "tags": [
          "Cron"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/cron/google-drive-sync": {
      "get": {
        "operationId": "getCronGoogledrivesync",
        "summary": "GET /api/cron/google-drive-sync",
        "tags": [
          "Cron"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/cron/knowledge-embeddings": {
      "get": {
        "operationId": "getCronKnowledgeembeddings",
        "summary": "GET /api/cron/knowledge-embeddings",
        "tags": [
          "Cron"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/github/webhook": {
      "post": {
        "operationId": "postGithubWebhook",
        "summary": "POST /api/github/webhook",
        "tags": [
          "Github"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          },
          {
            "$ref": "#/components/parameters/IdempotencyKey"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "requestBody": {
          "required": false,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/GenericJsonObject"
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    },
    "/api/health": {
      "get": {
        "operationId": "getHealth",
        "summary": "GET /api/health",
        "tags": [
          "System"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        }
      }
    },
    "/api/openapi.json": {
      "get": {
        "operationId": "getOpenapijson",
        "summary": "GET /api/openapi.json",
        "tags": [
          "System"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        }
      }
    },
    "/api/perminister/role-catalog": {
      "get": {
        "operationId": "getPerministerRolecatalog",
        "summary": "GET /api/perminister/role-catalog",
        "tags": [
          "Perminister"
        ],
        "parameters": [
          {
            "$ref": "#/components/parameters/XTraceId"
          }
        ],
        "responses": {
          "200": {
            "description": "Success",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/GenericJsonObject"
                }
              }
            }
          },
          "400": {
            "description": "Error response",
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/ErrorResponse"
                }
              }
            }
          }
        },
        "security": [
          {
            "BearerAuth": []
          }
        ]
      }
    }
  }
};

export function buildOpenApiSpec(): OpenApiDocument {
  return SPEC;
}
