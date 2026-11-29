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
      }
    },
    "schemas": {
      "ErrorResponse": {
        "type": "object",
        "required": [
          "error"
        ],
        "properties": {
          "error": {
            "type": "string"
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
