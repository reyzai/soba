// `bun run codegen:cloudflare-api` writes this file.
export const CLOUDFLARE_API: unknown = {
  "openapi": "3.0.3",
  "paths": {
    "/accounts": {
      "get": {
        "parameters": [
          {
            "name": "name",
            "in": "query",
            "schema": {
              "type": "string",
              "readOnly": true
            }
          },
          {
            "name": "page",
            "in": "query",
            "schema": {
              "type": "number",
              "default": 1,
              "minimum": 1
            }
          },
          {
            "name": "per_page",
            "in": "query",
            "schema": {
              "type": "number",
              "default": 20,
              "maximum": 50,
              "minimum": 5
            }
          },
          {
            "name": "direction",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "asc",
                "desc"
              ]
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/iam_response_collection_accounts"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/iam_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": []
      }
    },
    "/zones": {
      "get": {
        "parameters": [
          {
            "name": "name",
            "in": "query",
            "schema": {
              "type": "string",
              "maxLength": 253
            }
          },
          {
            "name": "status",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "initializing",
                "pending",
                "active",
                "moved"
              ]
            }
          },
          {
            "name": "type",
            "in": "query",
            "schema": {
              "type": "array",
              "items": {
                "enum": [
                  "full",
                  "partial",
                  "secondary",
                  "internal"
                ],
                "type": "string"
              }
            },
            "explode": false,
            "style": "form"
          },
          {
            "name": "account.id",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "account.name",
            "in": "query",
            "schema": {
              "type": "string",
              "maxLength": 253
            }
          },
          {
            "name": "page",
            "in": "query",
            "schema": {
              "type": "number",
              "default": 1,
              "minimum": 1
            }
          },
          {
            "name": "per_page",
            "in": "query",
            "schema": {
              "type": "number",
              "default": 20,
              "maximum": 50,
              "minimum": 5
            }
          },
          {
            "name": "order",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "name",
                "status",
                "account.id",
                "account.name",
                "plan.id"
              ]
            }
          },
          {
            "name": "direction",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "asc",
                "desc"
              ]
            }
          },
          {
            "name": "match",
            "in": "query",
            "schema": {
              "type": "string",
              "default": "all",
              "enum": [
                "any",
                "all"
              ]
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/zones_api-response-common"
                    },
                    {
                      "properties": {
                        "result_info": {
                          "$ref": "#/components/schemas/zones_result_info"
                        }
                      },
                      "type": "object"
                    },
                    {
                      "properties": {
                        "result": {
                          "type": "array",
                          "items": {
                            "$ref": "#/components/schemas/zones_zone"
                          }
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/zones_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Zone Zone Read"
        ]
      }
    },
    "/zones/{zone_id}/dns_records": {
      "get": {
        "parameters": [
          {
            "name": "zone_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/dns-records_identifier"
            }
          },
          {
            "$ref": "#/components/parameters/dns-records_name"
          },
          {
            "$ref": "#/components/parameters/dns-records_name_exact"
          },
          {
            "$ref": "#/components/parameters/dns-records_name_contains"
          },
          {
            "$ref": "#/components/parameters/dns-records_name_startswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_name_endswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_type"
          },
          {
            "$ref": "#/components/parameters/dns-records_content"
          },
          {
            "$ref": "#/components/parameters/dns-records_content_exact"
          },
          {
            "$ref": "#/components/parameters/dns-records_content_contains"
          },
          {
            "$ref": "#/components/parameters/dns-records_content_startswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_content_endswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_proxied"
          },
          {
            "$ref": "#/components/parameters/dns-records_match"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment_present"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment_absent"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment_exact"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment_contains"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment_startswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_comment_endswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_present"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_absent"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_exact"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_contains"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_startswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_endswith"
          },
          {
            "$ref": "#/components/parameters/dns-records_search"
          },
          {
            "$ref": "#/components/parameters/dns-records_tag_match"
          },
          {
            "$ref": "#/components/parameters/dns-records_cursor"
          },
          {
            "$ref": "#/components/parameters/dns-records_prev_cursor"
          },
          {
            "name": "page",
            "in": "query",
            "schema": {
              "$ref": "#/components/schemas/dns-records_page"
            }
          },
          {
            "name": "per_page",
            "in": "query",
            "schema": {
              "$ref": "#/components/schemas/dns-records_per_page"
            }
          },
          {
            "name": "order",
            "in": "query",
            "schema": {
              "$ref": "#/components/schemas/dns-records_order"
            }
          },
          {
            "name": "direction",
            "in": "query",
            "schema": {
              "$ref": "#/components/schemas/dns-records_direction"
            }
          },
          {
            "$ref": "#/components/parameters/dns-records_include_shadow_metadata"
          },
          {
            "$ref": "#/components/parameters/dns-records_shadowed_by_name"
          },
          {
            "$ref": "#/components/parameters/dns-records_shadowing_name"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/dns-records_dns_response_list"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/dns-records_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "DNS Read",
          "DNS Write"
        ]
      }
    },
    "/zones/{zone_id}/workers/routes": {
      "get": {
        "parameters": [
          {
            "name": "zone_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "type": "array",
                          "items": {
                            "$ref": "#/components/schemas/workers_route"
                          }
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Metadata Read-Only",
          "Workers Routes Write",
          "Workers Routes Read"
        ]
      }
    },
    "/accounts/{account_id}/access/apps": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          },
          {
            "name": "name",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "domain",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "aud",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "target_attributes",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "exact",
            "in": "query",
            "schema": {
              "type": "boolean"
            }
          },
          {
            "name": "search",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "$ref": "#/components/parameters/access_page"
          },
          {
            "$ref": "#/components/parameters/access_per_page"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_response_collection-7"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Apps Write",
          "Access: Apps Revoke",
          "Access: Apps Read",
          "Access: Apps and Policies Revoke",
          "Zero Trust Read",
          "Zero Trust Write",
          "Access: Apps and Policies Write",
          "Access: Apps and Policies Read"
        ]
      },
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/access_app_request"
              }
            }
          }
        },
        "responses": {
          "201": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/access_single_response-9"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/access_app_response"
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Apps Write",
          "Zero Trust Write",
          "Access: Apps and Policies Write"
        ]
      }
    },
    "/accounts/{account_id}/access/apps/{app_id}": {
      "put": {
        "parameters": [
          {
            "name": "app_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_app_id"
            }
          },
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/access_app_request"
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/access_single_response-9"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/access_app_response"
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Apps Write",
          "Zero Trust Write",
          "Access: Apps and Policies Write"
        ]
      }
    },
    "/accounts/{account_id}/r2/buckets": {
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_account_identifier"
            }
          },
          {
            "$ref": "#/components/parameters/r2_cf-r2-jurisdiction"
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "locationHint": {
                    "$ref": "#/components/schemas/r2_bucket_location"
                  },
                  "name": {
                    "$ref": "#/components/schemas/r2_bucket_name"
                  },
                  "storageClass": {
                    "$ref": "#/components/schemas/r2_storage_class"
                  }
                },
                "required": [
                  "name"
                ]
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/r2_v4_response"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/r2_bucket"
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/r2_v4_response_failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Auto Rag Write Run Engine",
          "Workers R2 Storage Write"
        ]
      }
    },
    "/accounts/{account_id}/r2/buckets/{bucket_name}": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_account_identifier"
            }
          },
          {
            "name": "bucket_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_bucket_name"
            }
          },
          {
            "$ref": "#/components/parameters/r2_cf-r2-jurisdiction"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/r2_v4_response"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/r2_bucket"
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/r2_v4_response_failure"
                }
              }
            }
          }
        },
        "x-api-token-group": []
      }
    },
    "/accounts/{account_id}/r2/buckets/{bucket_name}/domains/custom": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_account_identifier"
            }
          },
          {
            "name": "bucket_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_bucket_name"
            }
          },
          {
            "$ref": "#/components/parameters/r2_cf-r2-jurisdiction"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/r2_v4_response"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/r2_list_custom_domains_response"
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/r2_v4_response_failure"
                }
              }
            }
          }
        },
        "x-api-token-group": []
      }
    },
    "/accounts/{account_id}/r2/buckets/{bucket_name}/domains/managed": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_account_identifier"
            }
          },
          {
            "name": "bucket_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_bucket_name"
            }
          },
          {
            "$ref": "#/components/parameters/r2_cf-r2-jurisdiction"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/r2_v4_response"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/r2_managed_domain_response"
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/r2_v4_response_failure"
                }
              }
            }
          }
        },
        "x-api-token-group": []
      }
    },
    "/accounts/{account_id}/r2/buckets/{bucket_name}/objects": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_account_identifier"
            }
          },
          {
            "name": "bucket_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/r2_bucket_name"
            }
          },
          {
            "$ref": "#/components/parameters/r2_cf-r2-jurisdiction"
          },
          {
            "name": "per_page",
            "in": "query",
            "schema": {
              "type": "integer",
              "default": 20,
              "maximum": 1000,
              "minimum": 1
            }
          },
          {
            "name": "prefix",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "delimiter",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "cursor",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "start_after",
            "in": "query",
            "schema": {
              "type": "string"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "properties": {
                    "errors": {
                      "$ref": "#/components/schemas/r2_errors"
                    },
                    "messages": {
                      "$ref": "#/components/schemas/r2_messages"
                    },
                    "result": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/r2_r2_object"
                      }
                    },
                    "result_info": {
                      "$ref": "#/components/schemas/r2_r2_list_objects_result_info"
                    },
                    "success": {
                      "type": "boolean",
                      "enum": [
                        true
                      ]
                    }
                  },
                  "required": [
                    "success",
                    "errors",
                    "messages",
                    "result"
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/r2_v4_response_failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "AI Search Index Engine",
          "Auto Rag Write Run Engine",
          "Workers R2 Storage Bucket Item Write",
          "Workers R2 Storage Bucket Item Read",
          "Workers R2 Storage Write",
          "Workers R2 Storage Read"
        ]
      }
    },
    "/accounts/{account_id}/access/policies": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          },
          {
            "$ref": "#/components/parameters/access_page"
          },
          {
            "$ref": "#/components/parameters/access_per_page-2"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_response_collection-9"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Policies Write",
          "Access: Policies Read",
          "Zero Trust Read",
          "Zero Trust Write",
          "Access: Apps and Policies Write",
          "Access: Apps and Policies Read"
        ]
      },
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/access_policy_req"
              }
            }
          }
        },
        "responses": {
          "201": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_single_response-11"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Policies Write",
          "Zero Trust Write",
          "Access: Apps and Policies Write"
        ]
      }
    },
    "/accounts/{account_id}/access/policies/{policy_id}": {
      "put": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          },
          {
            "name": "policy_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_uuid-2"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/access_policy_req"
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_single_response-11"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Policies Write",
          "Zero Trust Write",
          "Access: Apps and Policies Write"
        ]
      }
    },
    "/accounts/{account_id}/workers/scripts/{script_name}": {
      "put": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          },
          {
            "name": "bindings_inherit",
            "in": "query",
            "schema": {
              "type": "string",
              "enum": [
                "strict"
              ]
            }
          }
        ],
        "requestBody": {
          "$ref": "#/components/requestBodies/workers_script_upload"
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_script-response-upload-single"
                    },
                    {
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "anyOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common-failure"
                    },
                    {
                      "$ref": "#/components/schemas/workers_exports_reconciliation_error_response"
                    }
                  ]
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Scripts Write",
          "Workers Admin",
          "Workers Editor",
          "Individual Workers Admin",
          "Individual Workers Editor"
        ]
      }
    },
    "/accounts/{account_id}/workers/scripts/{script_name}/assets-upload-session": {
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/workers_create-assets-upload-session-object"
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_create-assets-upload-session-response"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Admin",
          "Workers Scripts Write"
        ]
      }
    },
    "/accounts/{account_id}/workers/scripts/{script_name}/deployments": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          },
          {
            "name": "since",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "until",
            "in": "query",
            "schema": {
              "type": "string",
              "format": "date-time"
            }
          },
          {
            "name": "page",
            "in": "query",
            "schema": {
              "type": "integer",
              "default": 1,
              "minimum": 1
            }
          },
          {
            "name": "per_page",
            "in": "query",
            "schema": {
              "type": "integer",
              "default": 10,
              "maximum": 100,
              "minimum": 1
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-collection"
                    },
                    {
                      "properties": {
                        "result": {
                          "type": "object",
                          "properties": {
                            "deployments": {
                              "type": "array",
                              "items": {
                                "$ref": "#/components/schemas/workers_deployment"
                              }
                            }
                          },
                          "required": [
                            "deployments"
                          ]
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Tail Read",
          "Workers Scripts Write",
          "Workers Scripts Read",
          "Workers Admin",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Metadata Read-Only",
          "Individual Workers Admin",
          "Individual Workers Editor",
          "Individual Workers Content Read-Only",
          "Individual Workers Metadata Read-Only"
        ]
      }
    },
    "/accounts/{account_id}/workers/scripts/{script_name}/secrets": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "type": "array",
                          "items": {
                            "$ref": "#/components/schemas/workers_secret"
                          }
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Tail Read",
          "Workers Scripts Write",
          "Workers Scripts Read",
          "Workers Admin",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Metadata Read-Only",
          "Individual Workers Admin",
          "Individual Workers Editor",
          "Individual Workers Content Read-Only",
          "Individual Workers Metadata Read-Only"
        ]
      }
    },
    "/accounts/{account_id}/workers/scripts/{script_name}/settings": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_script-and-version-settings-response"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Tail Read",
          "Workers Scripts Write",
          "Workers Scripts Read",
          "Workers Admin",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Metadata Read-Only",
          "Individual Workers Admin",
          "Individual Workers Editor",
          "Individual Workers Content Read-Only",
          "Individual Workers Metadata Read-Only"
        ]
      }
    },
    "/accounts/{account_id}/workers/scripts/{script_name}/subdomain": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/workers_subdomain"
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Tail Read",
          "Workers Scripts Write",
          "Workers Scripts Read",
          "Workers Admin",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Metadata Read-Only",
          "Individual Workers Admin",
          "Individual Workers Editor",
          "Individual Workers Content Read-Only",
          "Individual Workers Metadata Read-Only"
        ]
      },
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "script_name",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_script_name"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "enabled": {
                    "type": "boolean"
                  },
                  "previews_enabled": {
                    "type": "boolean"
                  }
                },
                "required": [
                  "enabled"
                ]
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "type": "object",
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/workers_subdomain"
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Scripts Write",
          "Workers Admin",
          "Workers Editor",
          "Individual Workers Admin",
          "Individual Workers Editor"
        ]
      }
    },
    "/accounts/{account_id}/access/service_tokens": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          },
          {
            "name": "name",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "search",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "$ref": "#/components/parameters/access_page"
          },
          {
            "$ref": "#/components/parameters/access_per_page"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_response_collection-4"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Service Tokens Write",
          "Access: Service Tokens Read",
          "Zero Trust Read",
          "Zero Trust Write"
        ]
      },
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "client_secret_version": {
                    "$ref": "#/components/schemas/access_client_secret_version"
                  },
                  "duration": {
                    "$ref": "#/components/schemas/access_duration"
                  },
                  "enabled": {
                    "$ref": "#/components/schemas/access_enabled"
                  },
                  "name": {
                    "$ref": "#/components/schemas/access_name-2"
                  },
                  "previous_client_secret_expires_at": {
                    "$ref": "#/components/schemas/access_previous_client_secret_expires_at"
                  },
                  "tags": {
                    "$ref": "#/components/schemas/access_tags"
                  }
                },
                "required": [
                  "name"
                ]
              }
            }
          }
        },
        "responses": {
          "201": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_create_response"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Service Tokens Write",
          "Zero Trust Write"
        ]
      }
    },
    "/accounts/{account_id}/access/service_tokens/{service_token_id}/rotate": {
      "post": {
        "parameters": [
          {
            "name": "service_token_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_uuid"
            }
          },
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {
          "content": {
            "application/json": {
              "schema": {
                "type": "object",
                "properties": {
                  "previous_client_secret_expires_at": {
                    "type": "string",
                    "format": "date-time"
                  }
                }
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_create_response"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Service Tokens Write",
          "Zero Trust Write"
        ]
      }
    },
    "/accounts/{account_id}/access/groups": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          },
          {
            "name": "name",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "search",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "$ref": "#/components/parameters/access_page"
          },
          {
            "$ref": "#/components/parameters/access_per_page"
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_response_collection-2"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Groups Write",
          "Access: Groups Read",
          "Zero Trust Read",
          "Zero Trust Write",
          "Access: Organizations, Identity Providers, and Groups Write",
          "Access: Organizations, Identity Providers, and Groups Read"
        ]
      }
    },
    "/accounts/{account_id}/access/identity_providers": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          },
          {
            "name": "scim_enabled",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "$ref": "#/components/parameters/access_page"
          },
          {
            "name": "per_page",
            "in": "query",
            "schema": {
              "type": "integer",
              "default": 200,
              "maximum": 1000,
              "minimum": 1
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_response_collection"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Identity Providers Write",
          "Access: Identity Providers Read",
          "Zero Trust Read",
          "Zero Trust Write",
          "Access: Organizations, Identity Providers, and Groups Write",
          "Access: Organizations, Identity Providers, and Groups Read"
        ]
      },
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/access_identity-providers"
              }
            }
          }
        },
        "responses": {
          "201": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_single_response-3"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Identity Providers Write",
          "Zero Trust Write",
          "Access: Organizations, Identity Providers, and Groups Write"
        ]
      }
    },
    "/accounts/{account_id}/access/organizations": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/access_identifier"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_get_response"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/access_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Access: Organizations Write",
          "Access: Organizations Revoke",
          "Access: Organizations Read",
          "Access: Organizations, Identity Providers, and Groups Revoke",
          "Zero Trust Read",
          "Zero Trust Write",
          "Access: Organizations, Identity Providers, and Groups Write",
          "Access: Organizations, Identity Providers, and Groups Read"
        ]
      }
    },
    "/accounts/{account_id}/workers/assets/upload": {
      "post": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "base64",
            "in": "query",
            "required": true,
            "schema": {
              "type": "boolean",
              "enum": [
                true
              ]
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "multipart/form-data": {
              "encoding": {
                "*": {
                  "contentType": "*/*"
                }
              },
              "schema": {
                "type": "object",
                "additionalProperties": {
                  "type": "string"
                }
              }
            }
          }
        },
        "responses": {
          "201": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_completed-upload-assets-response"
                }
              }
            }
          },
          "202": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_upload-assets-response"
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": []
      }
    },
    "/accounts/{account_id}/workers/domains": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "zone_id",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "zone_name",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "service",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "hostname",
            "in": "query",
            "schema": {
              "type": "string"
            }
          },
          {
            "name": "environment",
            "in": "query",
            "schema": {
              "type": "string"
            },
            "deprecated": true
          },
          {
            "name": "previews_enabled",
            "in": "query",
            "schema": {
              "type": "boolean"
            }
          },
          {
            "name": "enabled",
            "in": "query",
            "schema": {
              "type": "boolean"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-collection"
                    },
                    {
                      "properties": {
                        "result": {
                          "type": "array",
                          "items": {
                            "$ref": "#/components/schemas/workers_Domain"
                          }
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Metadata Read-Only",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Admin",
          "Workers Scripts Write",
          "Workers Scripts Read"
        ]
      },
      "put": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/workers_Domain"
                  },
                  {
                    "required": [
                      "hostname",
                      "service"
                    ],
                    "type": "object"
                  }
                ]
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/workers_Domain"
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Editor",
          "Workers Admin",
          "Workers Scripts Write"
        ]
      }
    },
    "/accounts/{account_id}/workers/subdomain": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/workers_subdomain-2"
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Metadata Read-Only",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Admin",
          "Workers Scripts Write",
          "Workers Scripts Read"
        ]
      },
      "put": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          }
        ],
        "requestBody": {
          "required": true,
          "content": {
            "application/json": {
              "schema": {
                "$ref": "#/components/schemas/workers_subdomain-2"
              }
            }
          }
        },
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/workers_subdomain-2"
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "4XX": {
            "content": {
              "application/json": {
                "schema": {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                }
              }
            }
          }
        },
        "x-api-token-group": [
          "Workers Admin",
          "Workers Scripts Write"
        ]
      }
    },
    "/accounts/{account_id}/workers/workers/{worker_id}": {
      "get": {
        "parameters": [
          {
            "name": "account_id",
            "in": "path",
            "required": true,
            "schema": {
              "$ref": "#/components/schemas/workers_identifier"
            }
          },
          {
            "name": "worker_id",
            "in": "path",
            "required": true,
            "schema": {
              "type": "string"
            }
          }
        ],
        "requestBody": {},
        "responses": {
          "200": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common"
                    },
                    {
                      "properties": {
                        "result": {
                          "$ref": "#/components/schemas/workers_Worker"
                        }
                      },
                      "required": [
                        "result"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "400": {
            "content": {
              "application/json": {
                "schema": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_api-response-common-failure"
                    },
                    {
                      "properties": {
                        "errors": {
                          "type": "array",
                          "items": {
                            "discriminator": {
                              "mapping": {
                                "10003": "#/components/schemas/workers_ErrorMissingParam"
                              },
                              "propertyName": "code"
                            },
                            "oneOf": [
                              {
                                "$ref": "#/components/schemas/workers_ErrorMissingParam"
                              }
                            ],
                            "type": "object"
                          }
                        }
                      },
                      "required": [
                        "errors"
                      ],
                      "type": "object"
                    }
                  ]
                }
              }
            }
          },
          "404": {
            "$ref": "#/components/responses/workers_ErrorWorkerNotFound"
          },
          "500": {
            "$ref": "#/components/responses/workers_ErrorInternalServer"
          }
        },
        "x-api-token-group": [
          "Workers Tail Read",
          "Workers Scripts Write",
          "Workers Scripts Read",
          "Workers Admin",
          "Workers Editor",
          "Workers Content Read-Only",
          "Workers Metadata Read-Only",
          "Individual Workers Admin",
          "Individual Workers Editor",
          "Individual Workers Content Read-Only",
          "Individual Workers Metadata Read-Only"
        ]
      }
    }
  },
  "components": {
    "schemas": {
      "iam_response_collection_accounts": {
        "allOf": [
          {
            "$ref": "#/components/schemas/iam_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/iam_account"
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "iam_api-response-collection": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/iam_api-response-common"
          },
          {
            "properties": {
              "result_info": {
                "$ref": "#/components/schemas/iam_result_info"
              }
            },
            "type": "object"
          }
        ]
      },
      "iam_api-response-common": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/iam_messages"
          },
          "messages": {
            "$ref": "#/components/schemas/iam_messages"
          },
          "success": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages"
        ]
      },
      "iam_messages": {
        "type": "array",
        "items": {
          "properties": {
            "code": {
              "type": "integer",
              "minimum": 1000
            },
            "documentation_url": {
              "type": "string"
            },
            "message": {
              "type": "string"
            },
            "source": {
              "type": "object",
              "properties": {
                "pointer": {
                  "type": "string"
                }
              }
            }
          },
          "required": [
            "code",
            "message"
          ],
          "type": "object",
          "uniqueItems": true
        }
      },
      "iam_result_info": {
        "type": "object",
        "properties": {
          "count": {
            "type": "number"
          },
          "page": {
            "type": "number"
          },
          "per_page": {
            "type": "number"
          },
          "total_count": {
            "type": "number"
          }
        }
      },
      "iam_account": {
        "type": "object",
        "properties": {
          "created_on": {
            "type": "string",
            "format": "date-time",
            "readOnly": true
          },
          "id": {
            "$ref": "#/components/schemas/iam_common_components-schemas-identifier"
          },
          "legacy_flags": {
            "type": "object",
            "properties": {
              "enterprise_zone_quota": {
                "type": "object",
                "properties": {
                  "available": {
                    "type": "integer"
                  },
                  "current": {
                    "type": "integer"
                  },
                  "maximum": {
                    "type": "integer"
                  }
                }
              }
            },
            "readOnly": true
          },
          "managed_by": {
            "type": "object",
            "properties": {
              "parent_org_id": {
                "type": "string",
                "maxLength": 32,
                "readOnly": true
              },
              "parent_org_name": {
                "type": "string",
                "readOnly": true
              },
              "root_org_id": {
                "type": "string",
                "maxLength": 32,
                "readOnly": true
              },
              "should_display_parent_orgs": {
                "type": "boolean",
                "readOnly": true
              }
            }
          },
          "name": {
            "type": "string"
          },
          "settings": {
            "type": "object",
            "properties": {
              "abuse_contact_email": {
                "type": "string"
              },
              "enforce_twofactor": {
                "type": "boolean",
                "default": false
              }
            }
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/iam_account-type"
              }
            ],
            "readOnly": true
          }
        },
        "required": [
          "id",
          "name",
          "type"
        ]
      },
      "iam_common_components-schemas-identifier": {
        "type": "string",
        "maxLength": 32,
        "minLength": 32
      },
      "iam_account-type": {
        "enum": [
          "standard",
          "enterprise"
        ]
      },
      "iam_api-response-common-failure": {
        "type": "object",
        "properties": {
          "errors": {
            "allOf": [
              {
                "$ref": "#/components/schemas/iam_messages"
              }
            ],
            "minLength": 1
          },
          "messages": {
            "allOf": [
              {
                "$ref": "#/components/schemas/iam_messages"
              }
            ]
          },
          "result": {
            "type": "object",
            "enum": [
              null
            ],
            "nullable": true
          },
          "success": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "zones_api-response-common": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/zones_messages"
          },
          "messages": {
            "$ref": "#/components/schemas/zones_messages"
          },
          "success": {
            "type": "boolean"
          }
        },
        "required": [
          "success",
          "errors",
          "messages"
        ]
      },
      "zones_messages": {
        "type": "array",
        "items": {
          "properties": {
            "code": {
              "type": "integer",
              "minimum": 1000
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "code",
            "message"
          ],
          "type": "object",
          "uniqueItems": true
        }
      },
      "zones_result_info": {
        "type": "object",
        "properties": {
          "count": {
            "type": "number"
          },
          "page": {
            "type": "number"
          },
          "per_page": {
            "type": "number"
          },
          "total_count": {
            "type": "number"
          },
          "total_pages": {
            "type": "number"
          }
        }
      },
      "zones_zone": {
        "type": "object",
        "properties": {
          "account": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string",
                "maxLength": 32
              },
              "name": {
                "type": "string"
              }
            }
          },
          "activated_on": {
            "type": "string",
            "format": "date-time",
            "nullable": true,
            "readOnly": true
          },
          "cname_suffix": {
            "type": "string"
          },
          "created_on": {
            "type": "string",
            "format": "date-time",
            "readOnly": true
          },
          "development_mode": {
            "type": "number",
            "readOnly": true
          },
          "id": {
            "type": "string",
            "maxLength": 32
          },
          "meta": {
            "type": "object",
            "properties": {
              "cdn_only": {
                "type": "boolean"
              },
              "custom_certificate_quota": {
                "type": "integer"
              },
              "dns_only": {
                "type": "boolean"
              },
              "foundation_dns": {
                "type": "boolean"
              },
              "page_rule_quota": {
                "type": "integer"
              },
              "phishing_detected": {
                "type": "boolean"
              },
              "step": {
                "type": "integer"
              }
            }
          },
          "modified_on": {
            "type": "string",
            "format": "date-time",
            "readOnly": true
          },
          "name": {
            "type": "string",
            "maxLength": 253,
            "pattern": "^([a-zA-Z0-9][\\-a-zA-Z0-9]*\\.)+[\\-a-zA-Z0-9]{2,20}$"
          },
          "name_servers": {
            "type": "array",
            "items": {
              "format": "hostname",
              "type": "string"
            },
            "readOnly": true
          },
          "original_dnshost": {
            "type": "string",
            "maxLength": 50,
            "nullable": true,
            "readOnly": true
          },
          "original_name_servers": {
            "type": "array",
            "items": {
              "format": "hostname",
              "type": "string"
            },
            "nullable": true,
            "readOnly": true
          },
          "original_registrar": {
            "type": "string",
            "nullable": true,
            "readOnly": true
          },
          "owner": {
            "type": "object",
            "properties": {
              "id": {
                "$ref": "#/components/schemas/zones_identifier"
              },
              "name": {
                "type": "string"
              },
              "type": {
                "type": "string"
              }
            }
          },
          "paused": {
            "$ref": "#/components/schemas/zones_paused"
          },
          "permissions": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "deprecated": true
          },
          "plan": {
            "type": "object",
            "deprecated": true,
            "properties": {
              "can_subscribe": {
                "type": "boolean"
              },
              "currency": {
                "type": "string"
              },
              "externally_managed": {
                "type": "boolean"
              },
              "frequency": {
                "type": "string"
              },
              "id": {
                "$ref": "#/components/schemas/zones_identifier"
              },
              "is_subscribed": {
                "type": "boolean"
              },
              "legacy_discount": {
                "type": "boolean"
              },
              "legacy_id": {
                "type": "string"
              },
              "name": {
                "type": "string"
              },
              "price": {
                "type": "number"
              }
            }
          },
          "status": {
            "type": "string",
            "enum": [
              "initializing",
              "pending",
              "active",
              "moved"
            ],
            "readOnly": true
          },
          "tenant": {
            "type": "object",
            "properties": {
              "id": {
                "$ref": "#/components/schemas/zones_identifier"
              },
              "name": {
                "type": "string"
              }
            }
          },
          "tenant_unit": {
            "type": "object",
            "properties": {
              "id": {
                "$ref": "#/components/schemas/zones_identifier"
              }
            }
          },
          "type": {
            "$ref": "#/components/schemas/zones_type"
          },
          "vanity_name_servers": {
            "type": "array",
            "items": {
              "format": "hostname",
              "maxLength": 253,
              "type": "string"
            },
            "default": []
          },
          "verification_key": {
            "type": "string",
            "readOnly": true
          }
        },
        "required": [
          "id",
          "name",
          "development_mode",
          "owner",
          "account",
          "meta",
          "name_servers",
          "original_name_servers",
          "original_registrar",
          "original_dnshost",
          "created_on",
          "modified_on",
          "activated_on",
          "plan"
        ]
      },
      "zones_identifier": {
        "type": "string",
        "maxLength": 32
      },
      "zones_paused": {
        "type": "boolean",
        "default": false
      },
      "zones_type": {
        "type": "string",
        "default": "full",
        "enum": [
          "full",
          "partial",
          "secondary",
          "internal"
        ]
      },
      "zones_api-response-common-failure": {
        "type": "object",
        "properties": {
          "errors": {
            "allOf": [
              {
                "$ref": "#/components/schemas/zones_messages"
              }
            ],
            "minLength": 1
          },
          "messages": {
            "allOf": [
              {
                "$ref": "#/components/schemas/zones_messages"
              }
            ]
          },
          "result": {
            "type": "object",
            "nullable": true
          },
          "success": {
            "type": "boolean"
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "dns-records_identifier": {
        "type": "string",
        "maxLength": 32
      },
      "dns-records_type": {
        "type": "string",
        "enum": [
          "A",
          "AAAA",
          "CAA",
          "CERT",
          "CNAME",
          "DNSKEY",
          "DS",
          "HTTPS",
          "LOC",
          "MX",
          "NAPTR",
          "NS",
          "OPENPGPKEY",
          "PTR",
          "SMIMEA",
          "SRV",
          "SSHFP",
          "SVCB",
          "TLSA",
          "TXT",
          "URI"
        ]
      },
      "dns-records_proxied": {
        "type": "boolean",
        "default": false
      },
      "dns-records_match": {
        "type": "string",
        "default": "all",
        "enum": [
          "any",
          "all"
        ]
      },
      "dns-records_search": {
        "type": "string"
      },
      "dns-records_tag_match": {
        "type": "string",
        "default": "all",
        "enum": [
          "any",
          "all"
        ]
      },
      "dns-records_page": {
        "type": "number",
        "minimum": 1
      },
      "dns-records_per_page": {
        "type": "number",
        "default": 100,
        "maximum": 5000000,
        "minimum": 1
      },
      "dns-records_order": {
        "type": "string",
        "default": "type",
        "enum": [
          "type",
          "name",
          "content",
          "ttl",
          "proxied",
          "created_on",
          "modified_on"
        ]
      },
      "dns-records_direction": {
        "type": "string",
        "default": "asc",
        "enum": [
          "asc",
          "desc"
        ]
      },
      "dns-records_dns_response_list": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/dns-records_dns-record-response"
                }
              },
              "result_info": {
                "type": "object",
                "properties": {
                  "cursor": {
                    "type": "string"
                  },
                  "prev_cursor": {
                    "type": "string"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_api-response-collection": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_api-response-common"
          },
          {
            "properties": {
              "result_info": {
                "type": "object",
                "properties": {
                  "count": {
                    "type": "number"
                  },
                  "page": {
                    "type": "number"
                  },
                  "per_page": {
                    "type": "number"
                  },
                  "total_count": {
                    "type": "number"
                  },
                  "total_pages": {
                    "type": "number"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_api-response-common": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/dns-records_messages"
          },
          "messages": {
            "$ref": "#/components/schemas/dns-records_messages"
          },
          "success": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages"
        ]
      },
      "dns-records_messages": {
        "type": "array",
        "items": {
          "properties": {
            "code": {
              "type": "integer",
              "minimum": 1000
            },
            "documentation_url": {
              "type": "string"
            },
            "message": {
              "type": "string"
            },
            "source": {
              "type": "object",
              "properties": {
                "pointer": {
                  "type": "string"
                }
              }
            }
          },
          "required": [
            "code",
            "message"
          ],
          "type": "object",
          "uniqueItems": true
        }
      },
      "dns-records_dns-record-response": {
        "type": "object",
        "allOf": [
          {
            "anyOf": [
              {
                "$ref": "#/components/schemas/dns-records_dns-record-without-data"
              },
              {
                "$ref": "#/components/schemas/dns-records_dns-record-with-data"
              }
            ],
            "type": "object"
          },
          {
            "properties": {
              "comment_modified_on": {
                "type": "string",
                "format": "date-time",
                "readOnly": true
              },
              "created_on": {
                "type": "string",
                "format": "date-time",
                "readOnly": true
              },
              "id": {
                "$ref": "#/components/schemas/dns-records_identifier"
              },
              "meta": {
                "type": "object",
                "properties": {
                  "dead_glue": {
                    "type": "boolean",
                    "readOnly": true
                  },
                  "is_glue": {
                    "type": "boolean",
                    "readOnly": true
                  },
                  "shadowed_by": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "readOnly": true
                  },
                  "shadowed_records_count": {
                    "type": "integer",
                    "maximum": 10000,
                    "minimum": 0,
                    "readOnly": true
                  }
                },
                "readOnly": true
              },
              "modified_on": {
                "type": "string",
                "format": "date-time",
                "readOnly": true
              },
              "proxiable": {
                "type": "boolean",
                "readOnly": true
              },
              "tags_modified_on": {
                "type": "string",
                "format": "date-time",
                "readOnly": true
              }
            },
            "required": [
              "id",
              "proxiable",
              "created_on",
              "modified_on",
              "meta"
            ],
            "type": "object"
          }
        ],
        "required": [
          "name",
          "type",
          "content",
          "data",
          "proxied",
          "ttl",
          "settings",
          "comment",
          "tags"
        ]
      },
      "dns-records_dns-record-without-data": {
        "type": "object",
        "oneOf": [
          {
            "$ref": "#/components/schemas/dns-records_ARecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_AAAARecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_CNAMERecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_MXRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_NSRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_OPENPGPKEYRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_PTRRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_TXTRecord"
          }
        ]
      },
      "dns-records_ARecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "format": "ipv4",
                "type": "string"
              },
              "private_routing": {
                "type": "boolean",
                "default": false
              },
              "type": {
                "type": "string",
                "enum": [
                  "A"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_dns-record-shared-fields": {
        "type": "object",
        "properties": {
          "comment": {
            "$ref": "#/components/schemas/dns-records_comment"
          },
          "name": {
            "$ref": "#/components/schemas/dns-records_name"
          },
          "proxied": {
            "$ref": "#/components/schemas/dns-records_proxied"
          },
          "settings": {
            "$ref": "#/components/schemas/dns-records_settings"
          },
          "tags": {
            "$ref": "#/components/schemas/dns-records_tags"
          },
          "ttl": {
            "$ref": "#/components/schemas/dns-records_ttl"
          }
        }
      },
      "dns-records_comment": {
        "type": "string"
      },
      "dns-records_name": {
        "type": "string",
        "maxLength": 255,
        "minLength": 1
      },
      "dns-records_settings": {
        "type": "object",
        "properties": {
          "ipv4_only": {
            "type": "boolean",
            "default": false
          },
          "ipv6_only": {
            "type": "boolean",
            "default": false
          }
        }
      },
      "dns-records_tags": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "dns-records_ttl": {
        "type": "number",
        "default": 1,
        "anyOf": [
          {
            "maximum": 86400,
            "minimum": 30,
            "type": "number"
          },
          {
            "enum": [
              1
            ],
            "type": "number"
          }
        ]
      },
      "dns-records_AAAARecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "format": "ipv6",
                "type": "string"
              },
              "private_routing": {
                "type": "boolean",
                "default": false
              },
              "type": {
                "type": "string",
                "enum": [
                  "AAAA"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_CNAMERecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "type": "string"
              },
              "settings": {
                "type": "object",
                "properties": {
                  "flatten_cname": {
                    "type": "boolean",
                    "default": false
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "CNAME"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_MXRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "format": "hostname",
                "type": "string"
              },
              "priority": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/dns-records_priority"
                  }
                ]
              },
              "type": {
                "type": "string",
                "enum": [
                  "MX"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_priority": {
        "type": "number",
        "maximum": 65535,
        "minimum": 0
      },
      "dns-records_NSRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "type": "string"
              },
              "type": {
                "type": "string",
                "enum": [
                  "NS"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_OPENPGPKEYRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "type": "string"
              },
              "type": {
                "type": "string",
                "enum": [
                  "OPENPGPKEY"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_PTRRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "type": "string"
              },
              "type": {
                "type": "string",
                "enum": [
                  "PTR"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_TXTRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "type": "string"
              },
              "type": {
                "type": "string",
                "enum": [
                  "TXT"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_dns-record-with-data": {
        "type": "object",
        "oneOf": [
          {
            "$ref": "#/components/schemas/dns-records_CAARecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_CERTRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_DNSKEYRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_DSRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_HTTPSRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_LOCRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_NAPTRRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_SMIMEARecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_SRVRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_SSHFPRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_SVCBRecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_TLSARecord"
          },
          {
            "$ref": "#/components/schemas/dns-records_URIRecord"
          }
        ]
      },
      "dns-records_CAARecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "flags": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "tag": {
                    "type": "string"
                  },
                  "value": {
                    "type": "string"
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "CAA"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_CERTRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "algorithm": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "certificate": {
                    "type": "string"
                  },
                  "key_tag": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "type": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "CERT"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_DNSKEYRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "algorithm": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "flags": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "protocol": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "public_key": {
                    "type": "string"
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "DNSKEY"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_DSRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "algorithm": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "digest": {
                    "type": "string"
                  },
                  "digest_type": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "key_tag": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "DS"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_HTTPSRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "priority": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "target": {
                    "type": "string"
                  },
                  "value": {
                    "type": "string"
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "HTTPS"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_LOCRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "altitude": {
                    "type": "number",
                    "maximum": 42849672.95,
                    "minimum": -100000
                  },
                  "lat_degrees": {
                    "type": "number",
                    "maximum": 90,
                    "minimum": 0
                  },
                  "lat_direction": {
                    "type": "string",
                    "enum": [
                      "N",
                      "S"
                    ]
                  },
                  "lat_minutes": {
                    "type": "number",
                    "maximum": 59,
                    "minimum": 0
                  },
                  "lat_seconds": {
                    "type": "number",
                    "maximum": 59.999,
                    "minimum": 0
                  },
                  "long_degrees": {
                    "type": "number",
                    "maximum": 180,
                    "minimum": 0
                  },
                  "long_direction": {
                    "type": "string",
                    "enum": [
                      "E",
                      "W"
                    ]
                  },
                  "long_minutes": {
                    "type": "number",
                    "maximum": 59,
                    "minimum": 0
                  },
                  "long_seconds": {
                    "type": "number",
                    "maximum": 59.999,
                    "minimum": 0
                  },
                  "precision_horz": {
                    "type": "number",
                    "maximum": 90000000,
                    "minimum": 0
                  },
                  "precision_vert": {
                    "type": "number",
                    "maximum": 90000000,
                    "minimum": 0
                  },
                  "size": {
                    "type": "number",
                    "maximum": 90000000,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "LOC"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_NAPTRRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "flags": {
                    "type": "string"
                  },
                  "order": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "preference": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "regex": {
                    "type": "string"
                  },
                  "replacement": {
                    "type": "string"
                  },
                  "service": {
                    "type": "string"
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "NAPTR"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_SMIMEARecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "certificate": {
                    "type": "string"
                  },
                  "matching_type": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "selector": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "usage": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "SMIMEA"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_SRVRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "port": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "priority": {
                    "allOf": [
                      {
                        "$ref": "#/components/schemas/dns-records_priority"
                      }
                    ]
                  },
                  "target": {
                    "type": "string",
                    "format": "hostname"
                  },
                  "weight": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "SRV"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_SSHFPRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "algorithm": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "fingerprint": {
                    "type": "string"
                  },
                  "type": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "SSHFP"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_SVCBRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "priority": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  },
                  "target": {
                    "type": "string"
                  },
                  "value": {
                    "type": "string"
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "SVCB"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_TLSARecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "certificate": {
                    "type": "string"
                  },
                  "matching_type": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "selector": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  },
                  "usage": {
                    "type": "number",
                    "maximum": 255,
                    "minimum": 0
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "TLSA"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_URIRecord": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/dns-records_dns-record-shared-fields"
          },
          {
            "properties": {
              "content": {
                "readOnly": true,
                "type": "string"
              },
              "data": {
                "type": "object",
                "properties": {
                  "target": {
                    "type": "string"
                  },
                  "weight": {
                    "type": "number",
                    "maximum": 65535,
                    "minimum": 0
                  }
                }
              },
              "priority": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/dns-records_priority"
                  }
                ]
              },
              "type": {
                "type": "string",
                "enum": [
                  "URI"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "dns-records_api-response-common-failure": {
        "type": "object",
        "properties": {
          "errors": {
            "allOf": [
              {
                "$ref": "#/components/schemas/dns-records_messages"
              }
            ],
            "minLength": 1
          },
          "messages": {
            "allOf": [
              {
                "$ref": "#/components/schemas/dns-records_messages"
              }
            ]
          },
          "result": {
            "type": "object",
            "enum": [
              null
            ],
            "nullable": true
          },
          "success": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "workers_identifier": {
        "type": "string",
        "maxLength": 32
      },
      "workers_api-response-common": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/workers_messages"
          },
          "messages": {
            "$ref": "#/components/schemas/workers_messages"
          },
          "success": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages"
        ]
      },
      "workers_messages": {
        "type": "array",
        "items": {
          "properties": {
            "code": {
              "type": "integer",
              "minimum": 1000
            },
            "documentation_url": {
              "type": "string"
            },
            "message": {
              "type": "string"
            },
            "source": {
              "type": "object",
              "properties": {
                "pointer": {
                  "type": "string"
                }
              }
            }
          },
          "required": [
            "code",
            "message"
          ],
          "type": "object",
          "uniqueItems": true
        }
      },
      "workers_route": {
        "type": "object",
        "properties": {
          "id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_identifier"
              }
            ],
            "readOnly": true
          },
          "pattern": {
            "type": "string"
          },
          "script": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "pattern"
        ]
      },
      "workers_api-response-common-failure": {
        "type": "object",
        "properties": {
          "errors": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_messages"
              }
            ],
            "minLength": 1
          },
          "messages": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_messages"
              }
            ]
          },
          "result": {
            "type": "object",
            "enum": [
              null
            ],
            "nullable": true
          },
          "success": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "access_identifier": {
        "type": "string",
        "maxLength": 32
      },
      "access_response_collection-7": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/access_app_response"
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_api-response-collection": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-common"
          },
          {
            "properties": {
              "result_info": {
                "type": "object",
                "properties": {
                  "count": {
                    "type": "number"
                  },
                  "page": {
                    "type": "number"
                  },
                  "per_page": {
                    "type": "number"
                  },
                  "total_count": {
                    "type": "number"
                  },
                  "total_pages": {
                    "type": "number"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_api-response-common": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/access_messages"
          },
          "messages": {
            "$ref": "#/components/schemas/access_messages"
          },
          "success": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages"
        ]
      },
      "access_messages": {
        "type": "array",
        "items": {
          "properties": {
            "code": {
              "type": "integer",
              "minimum": 1000
            },
            "documentation_url": {
              "type": "string"
            },
            "message": {
              "type": "string"
            },
            "source": {
              "type": "object",
              "properties": {
                "pointer": {
                  "type": "string"
                }
              }
            }
          },
          "required": [
            "code",
            "message"
          ],
          "type": "object",
          "uniqueItems": true
        }
      },
      "access_app_response": {
        "anyOf": [
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_end_user_props"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_self_hosted_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_saas_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_ssh_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_vnc_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_app_launcher_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_warp_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_biso_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_proxy_endpoint_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_bookmark_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_infra_props"
              },
              {
                "$ref": "#/components/schemas/access_infra_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_rdp_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_mcp_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_basic_app_response_props"
              },
              {
                "$ref": "#/components/schemas/access_mcp_portal_props"
              },
              {
                "$ref": "#/components/schemas/access_app_resp_embedded_policies"
              }
            ],
            "type": "object"
          }
        ]
      },
      "access_basic_app_response_props": {
        "type": "object",
        "properties": {
          "aud": {
            "$ref": "#/components/schemas/access_aud-2"
          },
          "created_at": {
            "$ref": "#/components/schemas/access_created_at"
          },
          "id": {
            "$ref": "#/components/schemas/access_uuid"
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_updated_at"
          }
        }
      },
      "access_aud-2": {
        "type": "string",
        "maxLength": 64,
        "readOnly": true
      },
      "access_created_at": {
        "allOf": [
          {
            "type": "string"
          },
          {
            "$ref": "#/components/schemas/access_timestamp"
          }
        ]
      },
      "access_timestamp": {
        "type": "string",
        "format": "date-time"
      },
      "access_uuid": {
        "type": "string",
        "maxLength": 36
      },
      "access_updated_at": {
        "allOf": [
          {
            "type": "string"
          },
          {
            "$ref": "#/components/schemas/access_timestamp"
          }
        ]
      },
      "access_end_user_props": {
        "type": "object",
        "properties": {
          "allowed_idps": {
            "$ref": "#/components/schemas/access_allowed_idps"
          },
          "destinations": {
            "$ref": "#/components/schemas/access_end_user_destinations"
          },
          "domain": {
            "$ref": "#/components/schemas/access_domain"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "oauth_configuration": {
            "$ref": "#/components/schemas/access_end_user_oauth_configuration"
          },
          "self_hosted_domains": {
            "$ref": "#/components/schemas/access_self_hosted_domains"
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_type"
              },
              {
                "enum": [
                  "end_user"
                ],
                "type": "string"
              }
            ]
          },
          "user_populations": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_uuid"
            },
            "maxItems": 1,
            "minItems": 1
          }
        },
        "required": [
          "type",
          "oauth_configuration",
          "user_populations"
        ]
      },
      "access_allowed_idps": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "access_end_user_destinations": {
        "type": "array",
        "items": {
          "oneOf": [
            {
              "$ref": "#/components/schemas/access_end_user_public_destination"
            },
            {
              "$ref": "#/components/schemas/access_end_user_worker_destination"
            },
            {
              "$ref": "#/components/schemas/access_end_user_preview_worker_destination"
            },
            {
              "$ref": "#/components/schemas/access_end_user_all_workers_destination"
            },
            {
              "$ref": "#/components/schemas/access_end_user_all_preview_workers_destination"
            }
          ]
        }
      },
      "access_end_user_public_destination": {
        "type": "object",
        "properties": {
          "overrides": {
            "$ref": "#/components/schemas/access_destination_overrides"
          },
          "type": {
            "type": "string",
            "enum": [
              "public"
            ]
          },
          "uri": {
            "type": "string"
          }
        },
        "required": [
          "uri"
        ]
      },
      "access_destination_overrides": {
        "type": "array",
        "items": {
          "properties": {
            "behavior": {
              "type": "string",
              "enum": [
                "public"
              ]
            },
            "path_pattern": {
              "type": "string",
              "maxLength": 512,
              "pattern": "^/"
            }
          },
          "required": [
            "path_pattern",
            "behavior"
          ],
          "type": "object"
        },
        "maxItems": 25
      },
      "access_end_user_worker_destination": {
        "type": "object",
        "properties": {
          "overrides": {
            "$ref": "#/components/schemas/access_destination_overrides"
          },
          "type": {
            "type": "string",
            "enum": [
              "worker"
            ]
          },
          "worker_id": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "worker_id"
        ]
      },
      "access_end_user_preview_worker_destination": {
        "type": "object",
        "properties": {
          "overrides": {
            "$ref": "#/components/schemas/access_destination_overrides"
          },
          "type": {
            "type": "string",
            "enum": [
              "preview_worker"
            ]
          },
          "worker_id": {
            "type": "string"
          }
        },
        "required": [
          "type",
          "worker_id"
        ]
      },
      "access_end_user_all_workers_destination": {
        "type": "object",
        "properties": {
          "overrides": {
            "$ref": "#/components/schemas/access_destination_overrides"
          },
          "type": {
            "type": "string",
            "enum": [
              "all_workers"
            ]
          }
        },
        "required": [
          "type"
        ]
      },
      "access_end_user_all_preview_workers_destination": {
        "type": "object",
        "properties": {
          "overrides": {
            "$ref": "#/components/schemas/access_destination_overrides"
          },
          "type": {
            "type": "string",
            "enum": [
              "all_preview_workers"
            ]
          }
        },
        "required": [
          "type"
        ]
      },
      "access_domain": {
        "type": "string"
      },
      "access_name-8": {
        "type": "string"
      },
      "access_end_user_oauth_configuration": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_oauth_configuration"
          },
          {
            "properties": {
              "enabled": {
                "type": "boolean",
                "default": true,
                "enum": [
                  true
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_oauth_configuration": {
        "type": "object",
        "properties": {
          "device_authorization": {
            "type": "object",
            "properties": {
              "enabled": {
                "type": "boolean",
                "default": false
              }
            }
          },
          "dynamic_client_registration": {
            "type": "object",
            "properties": {
              "allow_any_on_localhost": {
                "type": "boolean"
              },
              "allow_any_on_loopback": {
                "type": "boolean"
              },
              "allowed_uris": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "enabled": {
                "type": "boolean"
              }
            }
          },
          "enabled": {
            "type": "boolean",
            "default": true
          },
          "grant": {
            "type": "object",
            "properties": {
              "access_token_lifetime": {
                "type": "string"
              },
              "session_duration": {
                "type": "string"
              }
            }
          }
        }
      },
      "access_self_hosted_domains": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": [],
        "deprecated": true
      },
      "access_type": {
        "type": "string",
        "enum": [
          "self_hosted",
          "end_user",
          "saas",
          "ssh",
          "vnc",
          "app_launcher",
          "warp",
          "biso",
          "bookmark",
          "dash_sso",
          "infrastructure",
          "rdp",
          "mcp",
          "mcp_portal",
          "proxy_endpoint"
        ]
      },
      "access_self_hosted_props": {
        "type": "object",
        "properties": {
          "allow_authenticate_via_warp": {
            "$ref": "#/components/schemas/access_allow_authenticate_via_warp-2"
          },
          "allow_iframe": {
            "$ref": "#/components/schemas/access_allow_iframe"
          },
          "allowed_idps": {
            "$ref": "#/components/schemas/access_allowed_idps"
          },
          "app_launcher_visible": {
            "$ref": "#/components/schemas/access_app_launcher_visible"
          },
          "assertion_alg": {
            "$ref": "#/components/schemas/access_assertion_alg"
          },
          "auto_redirect_to_identity": {
            "$ref": "#/components/schemas/access_auto_redirect_to_identity-2"
          },
          "cors_headers": {
            "$ref": "#/components/schemas/access_cors_headers"
          },
          "custom_deny_message": {
            "$ref": "#/components/schemas/access_custom_deny_message"
          },
          "custom_deny_url": {
            "$ref": "#/components/schemas/access_custom_deny_url"
          },
          "custom_non_identity_deny_url": {
            "$ref": "#/components/schemas/access_custom_non_identity_deny_url"
          },
          "custom_pages": {
            "$ref": "#/components/schemas/access_custom_pages-2"
          },
          "destinations": {
            "$ref": "#/components/schemas/access_destinations"
          },
          "domain": {
            "$ref": "#/components/schemas/access_domain"
          },
          "eager_redirect_cookie_setting": {
            "$ref": "#/components/schemas/access_eager_redirect_cookie_setting"
          },
          "enable_binding_cookie": {
            "$ref": "#/components/schemas/access_enable_binding_cookie"
          },
          "http_only_cookie_attribute": {
            "$ref": "#/components/schemas/access_http_only_cookie_attribute"
          },
          "logo_url": {
            "$ref": "#/components/schemas/access_logo_url"
          },
          "mfa_config": {
            "$ref": "#/components/schemas/access_mfa_config"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "oauth_configuration": {
            "$ref": "#/components/schemas/access_oauth_configuration"
          },
          "options_preflight_bypass": {
            "$ref": "#/components/schemas/access_options_preflight_bypass"
          },
          "path_cookie_attribute": {
            "$ref": "#/components/schemas/access_path_cookie_attribute"
          },
          "read_service_tokens_from_header": {
            "$ref": "#/components/schemas/access_read_service_tokens_from_header"
          },
          "same_site_cookie_attribute": {
            "$ref": "#/components/schemas/access_same_site_cookie_attribute"
          },
          "scim_config": {
            "$ref": "#/components/schemas/access_scim_config"
          },
          "self_hosted_domains": {
            "$ref": "#/components/schemas/access_self_hosted_domains"
          },
          "service_auth_401_redirect": {
            "$ref": "#/components/schemas/access_service_auth_401_redirect"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration-2"
          },
          "skip_interstitial": {
            "$ref": "#/components/schemas/access_skip_interstitial"
          },
          "tags": {
            "$ref": "#/components/schemas/access_tags-2"
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_type"
              },
              {
                "not": {
                  "enum": [
                    "end_user"
                  ],
                  "type": "string"
                },
                "type": "string"
              }
            ]
          },
          "use_clientless_isolation_app_launcher_url": {
            "$ref": "#/components/schemas/access_use_clientless_isolation_app_launcher_url"
          }
        },
        "required": [
          "type",
          "domain"
        ]
      },
      "access_allow_authenticate_via_warp-2": {
        "type": "boolean"
      },
      "access_allow_iframe": {
        "type": "boolean"
      },
      "access_app_launcher_visible": {
        "type": "boolean",
        "default": true
      },
      "access_assertion_alg": {
        "type": "string",
        "enum": [
          "RS256",
          "ML-DSA-44"
        ]
      },
      "access_auto_redirect_to_identity-2": {
        "type": "boolean",
        "default": false
      },
      "access_cors_headers": {
        "type": "object",
        "properties": {
          "allow_all_headers": {
            "$ref": "#/components/schemas/access_allow_all_headers"
          },
          "allow_all_methods": {
            "$ref": "#/components/schemas/access_allow_all_methods"
          },
          "allow_all_origins": {
            "$ref": "#/components/schemas/access_allow_all_origins"
          },
          "allow_credentials": {
            "$ref": "#/components/schemas/access_allow_credentials"
          },
          "allowed_headers": {
            "$ref": "#/components/schemas/access_allowed_headers"
          },
          "allowed_methods": {
            "$ref": "#/components/schemas/access_allowed_methods"
          },
          "allowed_origins": {
            "$ref": "#/components/schemas/access_allowed_origins"
          },
          "max_age": {
            "$ref": "#/components/schemas/access_max_age"
          }
        }
      },
      "access_allow_all_headers": {
        "type": "boolean"
      },
      "access_allow_all_methods": {
        "type": "boolean"
      },
      "access_allow_all_origins": {
        "type": "boolean"
      },
      "access_allow_credentials": {
        "type": "boolean"
      },
      "access_allowed_headers": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "access_allowed_methods": {
        "type": "array",
        "items": {
          "enum": [
            "GET",
            "POST",
            "HEAD",
            "PUT",
            "DELETE",
            "CONNECT",
            "OPTIONS",
            "TRACE",
            "PATCH"
          ],
          "type": "string"
        }
      },
      "access_allowed_origins": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "access_max_age": {
        "type": "number",
        "maximum": 86400,
        "minimum": -1
      },
      "access_custom_deny_message": {
        "type": "string"
      },
      "access_custom_deny_url": {
        "type": "string"
      },
      "access_custom_non_identity_deny_url": {
        "type": "string"
      },
      "access_custom_pages-2": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "access_destinations": {
        "type": "array",
        "items": {
          "oneOf": [
            {
              "properties": {
                "overrides": {
                  "$ref": "#/components/schemas/access_destination_overrides"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "public"
                  ]
                },
                "uri": {
                  "type": "string"
                }
              },
              "type": "object"
            },
            {
              "properties": {
                "cidr": {
                  "type": "string"
                },
                "hostname": {
                  "type": "string"
                },
                "l4_protocol": {
                  "type": "string",
                  "enum": [
                    "tcp",
                    "udp"
                  ]
                },
                "port_range": {
                  "type": "string"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "private"
                  ]
                },
                "vnet_id": {
                  "type": "string"
                }
              },
              "type": "object"
            },
            {
              "properties": {
                "mcp_server_id": {
                  "type": "string"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "via_mcp_server_portal"
                  ]
                }
              },
              "type": "object"
            },
            {
              "properties": {
                "overrides": {
                  "$ref": "#/components/schemas/access_destination_overrides"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "worker"
                  ]
                },
                "worker_id": {
                  "type": "string"
                }
              },
              "required": [
                "type",
                "worker_id"
              ],
              "type": "object"
            },
            {
              "properties": {
                "overrides": {
                  "$ref": "#/components/schemas/access_destination_overrides"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "preview_worker"
                  ]
                },
                "worker_id": {
                  "type": "string"
                }
              },
              "required": [
                "type",
                "worker_id"
              ],
              "type": "object"
            },
            {
              "properties": {
                "overrides": {
                  "$ref": "#/components/schemas/access_destination_overrides"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "all_workers"
                  ]
                }
              },
              "required": [
                "type"
              ],
              "type": "object"
            },
            {
              "properties": {
                "overrides": {
                  "$ref": "#/components/schemas/access_destination_overrides"
                },
                "type": {
                  "type": "string",
                  "enum": [
                    "all_preview_workers"
                  ]
                }
              },
              "required": [
                "type"
              ],
              "type": "object"
            }
          ]
        },
        "default": []
      },
      "access_eager_redirect_cookie_setting": {
        "type": "boolean",
        "default": true
      },
      "access_enable_binding_cookie": {
        "type": "boolean",
        "default": false
      },
      "access_http_only_cookie_attribute": {
        "type": "boolean",
        "default": true
      },
      "access_logo_url": {
        "type": "string"
      },
      "access_mfa_config": {
        "type": "object",
        "properties": {
          "allowed_authenticators": {
            "type": "array",
            "items": {
              "enum": [
                "totp",
                "biometrics",
                "security_key"
              ],
              "type": "string"
            }
          },
          "mfa_disabled": {
            "type": "boolean"
          },
          "session_duration": {
            "type": "string"
          }
        }
      },
      "access_options_preflight_bypass": {
        "type": "boolean"
      },
      "access_path_cookie_attribute": {
        "type": "boolean",
        "default": false
      },
      "access_read_service_tokens_from_header": {
        "type": "string"
      },
      "access_same_site_cookie_attribute": {
        "type": "string"
      },
      "access_scim_config": {
        "type": "object",
        "properties": {
          "authentication": {
            "oneOf": [
              {
                "$ref": "#/components/schemas/access_scim_config_single_authentication"
              },
              {
                "$ref": "#/components/schemas/access_scim_config_multi_authentication"
              }
            ]
          },
          "deactivate_on_delete": {
            "type": "boolean"
          },
          "enabled": {
            "type": "boolean"
          },
          "idp_uid": {
            "type": "string"
          },
          "mappings": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_scim_config_mapping"
            }
          },
          "remote_uri": {
            "type": "string"
          }
        },
        "required": [
          "remote_uri",
          "idp_uid"
        ]
      },
      "access_scim_config_single_authentication": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/access_scim_config_authentication_http_basic"
          },
          {
            "$ref": "#/components/schemas/access_scim_config_authentication_oauth_bearer_token"
          },
          {
            "$ref": "#/components/schemas/access_scim_config_authentication_oauth2"
          },
          {
            "$ref": "#/components/schemas/access_scim_config_authentication_access_service_token"
          }
        ]
      },
      "access_scim_config_authentication_http_basic": {
        "type": "object",
        "properties": {
          "password": {
            "type": "string"
          },
          "scheme": {
            "type": "string",
            "enum": [
              "httpbasic"
            ]
          },
          "user": {
            "type": "string"
          }
        },
        "required": [
          "scheme",
          "user",
          "password"
        ]
      },
      "access_scim_config_authentication_oauth_bearer_token": {
        "type": "object",
        "properties": {
          "scheme": {
            "type": "string",
            "enum": [
              "oauthbearertoken"
            ]
          },
          "token": {
            "type": "string"
          }
        },
        "required": [
          "scheme",
          "token"
        ]
      },
      "access_scim_config_authentication_oauth2": {
        "type": "object",
        "properties": {
          "authorization_url": {
            "type": "string"
          },
          "client_id": {
            "type": "string"
          },
          "client_secret": {
            "type": "string"
          },
          "scheme": {
            "type": "string",
            "enum": [
              "oauth2"
            ]
          },
          "scopes": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "token_url": {
            "type": "string"
          }
        },
        "required": [
          "scheme",
          "client_id",
          "client_secret",
          "authorization_url",
          "token_url"
        ]
      },
      "access_scim_config_authentication_access_service_token": {
        "type": "object",
        "properties": {
          "client_id": {
            "type": "string"
          },
          "client_secret": {
            "type": "string"
          },
          "scheme": {
            "type": "string",
            "enum": [
              "access_service_token"
            ]
          }
        },
        "required": [
          "scheme",
          "client_id",
          "client_secret"
        ]
      },
      "access_scim_config_multi_authentication": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_scim_config_single_authentication"
        }
      },
      "access_scim_config_mapping": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean"
          },
          "filter": {
            "type": "string"
          },
          "operations": {
            "type": "object",
            "properties": {
              "create": {
                "type": "boolean"
              },
              "delete": {
                "type": "boolean"
              },
              "update": {
                "type": "boolean"
              }
            }
          },
          "schema": {
            "type": "string"
          },
          "strictness": {
            "type": "string",
            "enum": [
              "strict",
              "passthrough"
            ]
          },
          "transform_jsonata": {
            "type": "string"
          }
        },
        "required": [
          "schema"
        ]
      },
      "access_service_auth_401_redirect": {
        "type": "boolean"
      },
      "access_session_duration-2": {
        "type": "string",
        "default": "24h"
      },
      "access_skip_interstitial": {
        "type": "boolean"
      },
      "access_tags-2": {
        "type": "array",
        "items": {
          "type": "string"
        },
        "default": []
      },
      "access_use_clientless_isolation_app_launcher_url": {
        "type": "boolean",
        "default": false
      },
      "access_app_resp_embedded_policies": {
        "type": "object",
        "properties": {
          "policies": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_app_policy_response"
            }
          }
        }
      },
      "access_app_policy_response": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_policy_resp"
          },
          {
            "properties": {
              "account_id": {
                "$ref": "#/components/schemas/access_identifier"
              },
              "precedence": {
                "$ref": "#/components/schemas/access_precedence"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_policy_resp": {
        "type": "object",
        "properties": {
          "approval_groups": {
            "$ref": "#/components/schemas/access_approval_groups"
          },
          "approval_required": {
            "$ref": "#/components/schemas/access_approval_required"
          },
          "connection_rules": {
            "$ref": "#/components/schemas/access_connection_rules"
          },
          "isolation_required": {
            "$ref": "#/components/schemas/access_isolation_required"
          },
          "mfa_config": {
            "$ref": "#/components/schemas/access_mfa_config"
          },
          "purpose_justification_prompt": {
            "$ref": "#/components/schemas/access_purpose_justification_prompt"
          },
          "purpose_justification_required": {
            "$ref": "#/components/schemas/access_purpose_justification_required"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration-3"
          }
        },
        "allOf": [
          {
            "$ref": "#/components/schemas/access_base_policy_resp"
          }
        ]
      },
      "access_approval_groups": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_approval_group"
        }
      },
      "access_approval_group": {
        "type": "object",
        "properties": {
          "approvals_needed": {
            "type": "number",
            "minimum": 0
          },
          "email_addresses": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "email_list_uuid": {
            "type": "string"
          }
        },
        "required": [
          "approvals_needed"
        ]
      },
      "access_approval_required": {
        "type": "boolean"
      },
      "access_connection_rules": {
        "type": "object",
        "properties": {
          "rdp": {
            "$ref": "#/components/schemas/access_connection_rules_rdp"
          }
        }
      },
      "access_connection_rules_rdp": {
        "type": "object",
        "properties": {
          "allowed_clipboard_local_to_remote_formats": {
            "$ref": "#/components/schemas/access_allowed_clipboard_local_to_remote_formats"
          },
          "allowed_clipboard_remote_to_local_formats": {
            "$ref": "#/components/schemas/access_allowed_clipboard_remote_to_local_formats"
          }
        }
      },
      "access_allowed_clipboard_local_to_remote_formats": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rdp_clipboard_format"
        }
      },
      "access_rdp_clipboard_format": {
        "type": "string",
        "enum": [
          "text",
          "file"
        ]
      },
      "access_allowed_clipboard_remote_to_local_formats": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rdp_clipboard_format"
        }
      },
      "access_isolation_required": {
        "type": "boolean"
      },
      "access_purpose_justification_prompt": {
        "type": "string"
      },
      "access_purpose_justification_required": {
        "type": "boolean"
      },
      "access_session_duration-3": {
        "type": "string",
        "nullable": true
      },
      "access_base_policy_resp": {
        "type": "object",
        "properties": {
          "created_at": {
            "$ref": "#/components/schemas/access_timestamp"
          },
          "decision": {
            "$ref": "#/components/schemas/access_decision"
          },
          "exclude": {
            "$ref": "#/components/schemas/access_exclude-2"
          },
          "id": {
            "$ref": "#/components/schemas/access_uuid-2"
          },
          "include": {
            "$ref": "#/components/schemas/access_include-2"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-9"
          },
          "policy_resolution_account_id": {
            "$ref": "#/components/schemas/access_policy_resolution_account_id"
          },
          "require": {
            "$ref": "#/components/schemas/access_require-2"
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_timestamp"
          }
        }
      },
      "access_decision": {
        "type": "string",
        "enum": [
          "allow",
          "deny",
          "non_identity",
          "bypass"
        ]
      },
      "access_exclude-2": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rule"
        },
        "default": []
      },
      "access_rule": {
        "type": "object",
        "oneOf": [
          {
            "$ref": "#/components/schemas/access_access_group_rule"
          },
          {
            "$ref": "#/components/schemas/access_any_valid_service_token_rule"
          },
          {
            "$ref": "#/components/schemas/access_auth_context_rule"
          },
          {
            "$ref": "#/components/schemas/access_authentication_method_rule"
          },
          {
            "$ref": "#/components/schemas/access_azure_group_rule"
          },
          {
            "$ref": "#/components/schemas/access_certificate_rule"
          },
          {
            "$ref": "#/components/schemas/access_common_name_rule"
          },
          {
            "$ref": "#/components/schemas/access_country_rule"
          },
          {
            "$ref": "#/components/schemas/access_device_posture_rule"
          },
          {
            "$ref": "#/components/schemas/access_domain_rule"
          },
          {
            "$ref": "#/components/schemas/access_email_list_rule"
          },
          {
            "$ref": "#/components/schemas/access_email_rule"
          },
          {
            "$ref": "#/components/schemas/access_everyone_rule"
          },
          {
            "$ref": "#/components/schemas/access_external_evaluation_rule"
          },
          {
            "$ref": "#/components/schemas/access_github_organization_rule"
          },
          {
            "$ref": "#/components/schemas/access_gsuite_group_rule"
          },
          {
            "$ref": "#/components/schemas/access_login_method_rule"
          },
          {
            "$ref": "#/components/schemas/access_ip_list_rule"
          },
          {
            "$ref": "#/components/schemas/access_ip_rule"
          },
          {
            "$ref": "#/components/schemas/access_okta_group_rule"
          },
          {
            "$ref": "#/components/schemas/access_saml_group_rule"
          },
          {
            "$ref": "#/components/schemas/access_oidc_claim_rule"
          },
          {
            "$ref": "#/components/schemas/access_service_token_rule"
          },
          {
            "$ref": "#/components/schemas/access_service_token_tag_rule"
          },
          {
            "$ref": "#/components/schemas/access_linked_app_token_rule"
          },
          {
            "$ref": "#/components/schemas/access_user_risk_score_rule"
          },
          {
            "$ref": "#/components/schemas/access_cloudflare_account_member_rule"
          }
        ]
      },
      "access_access_group_rule": {
        "type": "object",
        "properties": {
          "group": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "required": [
          "group"
        ]
      },
      "access_any_valid_service_token_rule": {
        "type": "object",
        "properties": {
          "any_valid_service_token": {
            "type": "object"
          }
        },
        "required": [
          "any_valid_service_token"
        ]
      },
      "access_auth_context_rule": {
        "type": "object",
        "properties": {
          "auth_context": {
            "type": "object",
            "properties": {
              "ac_id": {
                "type": "string"
              },
              "id": {
                "type": "string"
              },
              "identity_provider_id": {
                "type": "string"
              }
            },
            "required": [
              "id",
              "identity_provider_id",
              "ac_id"
            ]
          }
        },
        "required": [
          "auth_context"
        ]
      },
      "access_authentication_method_rule": {
        "type": "object",
        "properties": {
          "auth_method": {
            "type": "object",
            "properties": {
              "auth_method": {
                "type": "string"
              }
            },
            "required": [
              "auth_method"
            ]
          }
        },
        "required": [
          "auth_method"
        ]
      },
      "access_azure_group_rule": {
        "type": "object",
        "properties": {
          "azureAD": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              },
              "identity_provider_id": {
                "type": "string"
              }
            },
            "required": [
              "id",
              "identity_provider_id"
            ]
          }
        },
        "required": [
          "azureAD"
        ]
      },
      "access_certificate_rule": {
        "type": "object",
        "properties": {
          "certificate": {
            "type": "object"
          }
        },
        "required": [
          "certificate"
        ]
      },
      "access_common_name_rule": {
        "type": "object",
        "properties": {
          "common_name": {
            "type": "object",
            "properties": {
              "common_name": {
                "type": "string"
              }
            },
            "required": [
              "common_name"
            ]
          }
        },
        "required": [
          "common_name"
        ]
      },
      "access_country_rule": {
        "type": "object",
        "properties": {
          "geo": {
            "type": "object",
            "properties": {
              "country_code": {
                "type": "string"
              }
            },
            "required": [
              "country_code"
            ]
          }
        },
        "required": [
          "geo"
        ]
      },
      "access_device_posture_rule": {
        "type": "object",
        "properties": {
          "device_posture": {
            "type": "object",
            "properties": {
              "account_id": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_identifier"
                  }
                ]
              },
              "integration_uid": {
                "type": "string"
              }
            },
            "required": [
              "integration_uid"
            ]
          }
        },
        "required": [
          "device_posture"
        ]
      },
      "access_domain_rule": {
        "type": "object",
        "properties": {
          "email_domain": {
            "type": "object",
            "properties": {
              "domain": {
                "type": "string"
              }
            },
            "required": [
              "domain"
            ]
          }
        },
        "required": [
          "email_domain"
        ]
      },
      "access_email_list_rule": {
        "type": "object",
        "properties": {
          "email_list": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "required": [
          "email_list"
        ]
      },
      "access_email_rule": {
        "type": "object",
        "properties": {
          "email": {
            "type": "object",
            "properties": {
              "email": {
                "type": "string",
                "format": "email"
              }
            },
            "required": [
              "email"
            ]
          }
        },
        "required": [
          "email"
        ]
      },
      "access_everyone_rule": {
        "type": "object",
        "properties": {
          "everyone": {
            "type": "object"
          }
        },
        "required": [
          "everyone"
        ]
      },
      "access_external_evaluation_rule": {
        "type": "object",
        "properties": {
          "external_evaluation": {
            "type": "object",
            "properties": {
              "evaluate_url": {
                "type": "string"
              },
              "keys_url": {
                "type": "string"
              }
            },
            "required": [
              "evaluate_url",
              "keys_url"
            ]
          }
        },
        "required": [
          "external_evaluation"
        ]
      },
      "access_github_organization_rule": {
        "type": "object",
        "properties": {
          "github-organization": {
            "type": "object",
            "properties": {
              "identity_provider_id": {
                "type": "string"
              },
              "name": {
                "type": "string"
              },
              "team": {
                "type": "string"
              }
            },
            "required": [
              "name",
              "identity_provider_id"
            ]
          }
        },
        "required": [
          "github-organization"
        ]
      },
      "access_gsuite_group_rule": {
        "type": "object",
        "properties": {
          "gsuite": {
            "type": "object",
            "properties": {
              "email": {
                "type": "string"
              },
              "identity_provider_id": {
                "type": "string"
              }
            },
            "required": [
              "email",
              "identity_provider_id"
            ]
          }
        },
        "required": [
          "gsuite"
        ]
      },
      "access_login_method_rule": {
        "type": "object",
        "properties": {
          "login_method": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "required": [
          "login_method"
        ]
      },
      "access_ip_list_rule": {
        "type": "object",
        "properties": {
          "ip_list": {
            "type": "object",
            "properties": {
              "id": {
                "type": "string"
              }
            },
            "required": [
              "id"
            ]
          }
        },
        "required": [
          "ip_list"
        ]
      },
      "access_ip_rule": {
        "type": "object",
        "properties": {
          "ip": {
            "type": "object",
            "properties": {
              "ip": {
                "type": "string"
              }
            },
            "required": [
              "ip"
            ]
          }
        },
        "required": [
          "ip"
        ]
      },
      "access_okta_group_rule": {
        "type": "object",
        "properties": {
          "okta": {
            "type": "object",
            "properties": {
              "identity_provider_id": {
                "type": "string"
              },
              "name": {
                "type": "string"
              }
            },
            "required": [
              "name",
              "identity_provider_id"
            ]
          }
        },
        "required": [
          "okta"
        ]
      },
      "access_saml_group_rule": {
        "type": "object",
        "properties": {
          "saml": {
            "type": "object",
            "properties": {
              "attribute_name": {
                "type": "string"
              },
              "attribute_value": {
                "type": "string"
              },
              "identity_provider_id": {
                "type": "string"
              }
            },
            "required": [
              "attribute_name",
              "attribute_value",
              "identity_provider_id"
            ]
          }
        },
        "required": [
          "saml"
        ]
      },
      "access_oidc_claim_rule": {
        "type": "object",
        "properties": {
          "oidc": {
            "type": "object",
            "properties": {
              "claim_name": {
                "type": "string"
              },
              "claim_value": {
                "type": "string"
              },
              "identity_provider_id": {
                "type": "string"
              }
            },
            "required": [
              "claim_name",
              "claim_value",
              "identity_provider_id"
            ]
          }
        },
        "required": [
          "oidc"
        ]
      },
      "access_service_token_rule": {
        "type": "object",
        "properties": {
          "service_token": {
            "type": "object",
            "properties": {
              "token_id": {
                "type": "string"
              }
            },
            "required": [
              "token_id"
            ]
          }
        },
        "required": [
          "service_token"
        ]
      },
      "access_service_token_tag_rule": {
        "type": "object",
        "properties": {
          "service_token_tag": {
            "type": "object",
            "properties": {
              "key": {
                "type": "string",
                "maxLength": 256,
                "minLength": 1
              },
              "value": {
                "type": "string",
                "maxLength": 256,
                "minLength": 1
              }
            },
            "required": [
              "key",
              "value"
            ]
          }
        },
        "required": [
          "service_token_tag"
        ]
      },
      "access_linked_app_token_rule": {
        "type": "object",
        "properties": {
          "linked_app_token": {
            "type": "object",
            "properties": {
              "app_uid": {
                "type": "string"
              }
            },
            "required": [
              "app_uid"
            ]
          }
        },
        "required": [
          "linked_app_token"
        ]
      },
      "access_user_risk_score_rule": {
        "type": "object",
        "properties": {
          "user_risk_score": {
            "type": "object",
            "properties": {
              "user_risk_score": {
                "type": "array",
                "items": {
                  "enum": [
                    "low",
                    "medium",
                    "high",
                    "unscored"
                  ],
                  "type": "string"
                },
                "minItems": 1
              }
            },
            "required": [
              "user_risk_score"
            ]
          }
        },
        "required": [
          "user_risk_score"
        ]
      },
      "access_cloudflare_account_member_rule": {
        "type": "object",
        "properties": {
          "cloudflare_account_member": {
            "type": "object",
            "properties": {
              "account_id": {
                "$ref": "#/components/schemas/access_identifier"
              }
            }
          }
        },
        "required": [
          "cloudflare_account_member"
        ]
      },
      "access_uuid-2": {
        "type": "string",
        "maxLength": 36
      },
      "access_include-2": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rule"
        },
        "default": []
      },
      "access_name-9": {
        "type": "string"
      },
      "access_policy_resolution_account_id": {
        "type": "string"
      },
      "access_require-2": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rule"
        },
        "default": []
      },
      "access_precedence": {
        "type": "integer"
      },
      "access_saas_props": {
        "type": "object",
        "properties": {
          "allowed_idps": {
            "$ref": "#/components/schemas/access_allowed_idps"
          },
          "app_launcher_visible": {
            "$ref": "#/components/schemas/access_app_launcher_visible"
          },
          "assertion_alg": {
            "$ref": "#/components/schemas/access_assertion_alg"
          },
          "auto_redirect_to_identity": {
            "$ref": "#/components/schemas/access_auto_redirect_to_identity-2"
          },
          "custom_pages": {
            "$ref": "#/components/schemas/access_custom_pages-2"
          },
          "logo_url": {
            "$ref": "#/components/schemas/access_logo_url"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "saas_app": {
            "type": "object",
            "oneOf": [
              {
                "$ref": "#/components/schemas/access_saml_saas_app"
              },
              {
                "$ref": "#/components/schemas/access_oidc_saas_app"
              }
            ]
          },
          "scim_config": {
            "$ref": "#/components/schemas/access_scim_config"
          },
          "tags": {
            "$ref": "#/components/schemas/access_tags-2"
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_type"
              },
              {
                "type": "string"
              }
            ]
          }
        }
      },
      "access_saml_saas_app": {
        "type": "object",
        "properties": {
          "auth_type": {
            "type": "string",
            "enum": [
              "saml",
              "oidc"
            ]
          },
          "consumer_service_url": {
            "type": "string"
          },
          "created_at": {
            "$ref": "#/components/schemas/access_created_at"
          },
          "custom_attributes": {
            "type": "array",
            "items": {
              "properties": {
                "friendly_name": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                },
                "name_format": {
                  "type": "string",
                  "enum": [
                    "urn:oasis:names:tc:SAML:2.0:attrname-format:unspecified",
                    "urn:oasis:names:tc:SAML:2.0:attrname-format:basic",
                    "urn:oasis:names:tc:SAML:2.0:attrname-format:uri"
                  ]
                },
                "required": {
                  "type": "boolean"
                },
                "source": {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string"
                    },
                    "name_by_idp": {
                      "type": "array",
                      "items": {
                        "properties": {
                          "idp_id": {
                            "type": "string"
                          },
                          "source_name": {
                            "type": "string"
                          }
                        },
                        "type": "object"
                      }
                    }
                  }
                }
              },
              "type": "object"
            }
          },
          "default_relay_state": {
            "type": "string"
          },
          "idp_entity_id": {
            "type": "string"
          },
          "name_id_format": {
            "type": "string",
            "enum": [
              "id",
              "email"
            ]
          },
          "name_id_transform_jsonata": {
            "type": "string"
          },
          "public_key": {
            "type": "string"
          },
          "saml_attribute_transform_jsonata": {
            "type": "string"
          },
          "sp_entity_id": {
            "type": "string"
          },
          "sso_endpoint": {
            "type": "string"
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_updated_at"
          }
        }
      },
      "access_oidc_saas_app": {
        "type": "object",
        "properties": {
          "access_token_lifetime": {
            "type": "string"
          },
          "allow_pkce_without_client_secret": {
            "type": "boolean"
          },
          "app_launcher_url": {
            "type": "string"
          },
          "auth_type": {
            "type": "string",
            "enum": [
              "saml",
              "oidc"
            ]
          },
          "client_id": {
            "type": "string"
          },
          "client_secret": {
            "type": "string"
          },
          "created_at": {
            "$ref": "#/components/schemas/access_created_at"
          },
          "custom_claims": {
            "type": "array",
            "items": {
              "properties": {
                "name": {
                  "type": "string"
                },
                "required": {
                  "type": "boolean"
                },
                "scope": {
                  "type": "string",
                  "enum": [
                    "groups",
                    "profile",
                    "email",
                    "openid"
                  ]
                },
                "source": {
                  "type": "object",
                  "properties": {
                    "name": {
                      "type": "string"
                    },
                    "name_by_idp": {
                      "type": "object",
                      "additionalProperties": {
                        "type": "string"
                      }
                    }
                  }
                }
              },
              "type": "object"
            }
          },
          "grant_types": {
            "type": "array",
            "items": {
              "enum": [
                "authorization_code",
                "authorization_code_with_pkce",
                "refresh_tokens",
                "hybrid",
                "implicit"
              ],
              "type": "string"
            }
          },
          "group_filter_regex": {
            "type": "string"
          },
          "hybrid_and_implicit_options": {
            "type": "object",
            "properties": {
              "return_access_token_from_authorization_endpoint": {
                "type": "boolean"
              },
              "return_id_token_from_authorization_endpoint": {
                "type": "boolean"
              }
            }
          },
          "public_key": {
            "type": "string"
          },
          "redirect_uris": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "refresh_token_options": {
            "type": "object",
            "properties": {
              "lifetime": {
                "type": "string"
              }
            }
          },
          "scopes": {
            "type": "array",
            "items": {
              "enum": [
                "openid",
                "groups",
                "email",
                "profile"
              ],
              "type": "string"
            }
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_updated_at"
          }
        }
      },
      "access_ssh_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_self_hosted_props"
          },
          {
            "properties": {
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_vnc_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_self_hosted_props"
          },
          {
            "properties": {
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_app_launcher_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_feature_app_props"
          },
          {
            "properties": {
              "app_launcher_logo_url": {
                "$ref": "#/components/schemas/access_app_launcher_logo_url"
              },
              "bg_color": {
                "$ref": "#/components/schemas/access_bg_color"
              },
              "domain": {
                "type": "string",
                "readOnly": true
              },
              "footer_links": {
                "$ref": "#/components/schemas/access_footer_links"
              },
              "header_bg_color": {
                "$ref": "#/components/schemas/access_header_bg_color"
              },
              "landing_page_design": {
                "$ref": "#/components/schemas/access_landing_page_design"
              },
              "name": {
                "type": "string",
                "default": "App Launcher",
                "readOnly": true
              },
              "skip_app_launcher_login_page": {
                "$ref": "#/components/schemas/access_skip_app_launcher_login_page"
              },
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_feature_app_props": {
        "type": "object",
        "properties": {
          "allowed_idps": {
            "$ref": "#/components/schemas/access_allowed_idps"
          },
          "assertion_alg": {
            "$ref": "#/components/schemas/access_assertion_alg"
          },
          "auto_redirect_to_identity": {
            "$ref": "#/components/schemas/access_auto_redirect_to_identity-2"
          },
          "custom_deny_url": {
            "$ref": "#/components/schemas/access_custom_deny_url"
          },
          "custom_non_identity_deny_url": {
            "$ref": "#/components/schemas/access_custom_non_identity_deny_url"
          },
          "custom_pages": {
            "$ref": "#/components/schemas/access_custom_pages-2"
          },
          "domain": {
            "$ref": "#/components/schemas/access_domain"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration-2"
          },
          "type": {
            "$ref": "#/components/schemas/access_type"
          }
        },
        "required": [
          "type"
        ]
      },
      "access_app_launcher_logo_url": {
        "type": "string"
      },
      "access_bg_color": {
        "type": "string"
      },
      "access_footer_links": {
        "type": "array",
        "items": {
          "properties": {
            "name": {
              "type": "string"
            },
            "url": {
              "type": "string"
            }
          },
          "required": [
            "name",
            "url"
          ],
          "type": "object"
        }
      },
      "access_header_bg_color": {
        "type": "string"
      },
      "access_landing_page_design": {
        "type": "object",
        "properties": {
          "button_color": {
            "$ref": "#/components/schemas/access_button_color"
          },
          "button_text_color": {
            "$ref": "#/components/schemas/access_button_text_color"
          },
          "image_url": {
            "$ref": "#/components/schemas/access_image_url"
          },
          "message": {
            "$ref": "#/components/schemas/access_message"
          },
          "title": {
            "$ref": "#/components/schemas/access_title"
          }
        }
      },
      "access_button_color": {
        "type": "string"
      },
      "access_button_text_color": {
        "type": "string"
      },
      "access_image_url": {
        "type": "string"
      },
      "access_message": {
        "type": "string"
      },
      "access_title": {
        "type": "string",
        "default": "Welcome!"
      },
      "access_skip_app_launcher_login_page": {
        "type": "boolean",
        "default": false
      },
      "access_warp_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_feature_app_props"
          },
          {
            "properties": {
              "domain": {
                "type": "string",
                "readOnly": true
              },
              "name": {
                "type": "string",
                "default": "Warp Login App",
                "readOnly": true
              },
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_biso_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_feature_app_props"
          },
          {
            "properties": {
              "domain": {
                "type": "string",
                "readOnly": true
              },
              "name": {
                "type": "string",
                "default": "Clientless Web Isolation",
                "readOnly": true
              },
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_proxy_endpoint_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_feature_app_props"
          },
          {
            "properties": {
              "domain": {
                "type": "string",
                "pattern": "^[A-Za-z0-9]{10}\\.proxy\\.cloudflare-gateway\\.com$"
              },
              "name": {
                "type": "string",
                "default": "Gateway Proxy"
              },
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_bookmark_props": {
        "type": "object",
        "properties": {
          "app_launcher_visible": {
            "$ref": "#/components/schemas/access_app_launcher_visible"
          },
          "assertion_alg": {
            "$ref": "#/components/schemas/access_assertion_alg"
          },
          "domain": {
            "type": "string"
          },
          "logo_url": {
            "$ref": "#/components/schemas/access_logo_url"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "tags": {
            "$ref": "#/components/schemas/access_tags-2"
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_type"
              },
              {
                "type": "string"
              }
            ]
          }
        }
      },
      "access_infra_props": {
        "type": "object",
        "allOf": [
          {
            "properties": {
              "assertion_alg": {
                "$ref": "#/components/schemas/access_assertion_alg"
              },
              "mfa_config": {
                "$ref": "#/components/schemas/access_infra_mfa_config"
              },
              "name": {
                "$ref": "#/components/schemas/access_name-8"
              },
              "session_duration": {
                "type": "string",
                "default": "24h"
              },
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          },
          {
            "$ref": "#/components/schemas/access_app_resp_embedded_target_criteria_infra"
          }
        ],
        "required": [
          "type",
          "target_criteria"
        ]
      },
      "access_infra_mfa_config": {
        "type": "object",
        "properties": {
          "allowed_authenticators": {
            "type": "array",
            "items": {
              "enum": [
                "piv_key",
                "ssh_fido2_key"
              ],
              "type": "string"
            }
          },
          "mfa_disabled": {
            "type": "boolean"
          },
          "session_duration": {
            "type": "string"
          }
        }
      },
      "access_app_resp_embedded_target_criteria_infra": {
        "type": "object",
        "properties": {
          "target_criteria": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_target_criteria_infra_app"
            }
          }
        }
      },
      "access_target_criteria_infra_app": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_target_criteria_base"
          },
          {
            "properties": {
              "protocol": {
                "type": "string",
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_protocol_infra_app"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_target_criteria_base": {
        "type": "object",
        "properties": {
          "exclude": {
            "type": "object",
            "allOf": [
              {
                "$ref": "#/components/schemas/access_target_rule"
              }
            ]
          },
          "include": {
            "type": "object",
            "allOf": [
              {
                "$ref": "#/components/schemas/access_target_rule"
              }
            ]
          },
          "port": {
            "type": "integer",
            "allOf": [
              {
                "$ref": "#/components/schemas/access_port"
              }
            ]
          },
          "require": {
            "type": "object",
            "allOf": [
              {
                "$ref": "#/components/schemas/access_target_rule"
              }
            ]
          },
          "target_attributes": {
            "type": "object",
            "allOf": [
              {
                "$ref": "#/components/schemas/access_target_attributes"
              }
            ]
          }
        },
        "oneOf": [
          {
            "not": {
              "anyOf": [
                {
                  "required": [
                    "include"
                  ],
                  "type": "object"
                },
                {
                  "required": [
                    "require"
                  ],
                  "type": "object"
                },
                {
                  "required": [
                    "exclude"
                  ],
                  "type": "object"
                }
              ],
              "type": "object"
            },
            "required": [
              "target_attributes"
            ],
            "type": "object"
          },
          {
            "not": {
              "required": [
                "target_attributes"
              ],
              "type": "object"
            },
            "required": [
              "include"
            ],
            "type": "object"
          }
        ],
        "required": [
          "port",
          "protocol"
        ]
      },
      "access_target_rule": {
        "type": "object",
        "properties": {
          "tags": {
            "type": "object",
            "additionalProperties": {
              "items": {
                "minLength": 1,
                "type": "string"
              },
              "maxItems": 50,
              "minItems": 1,
              "type": "array"
            },
            "maxProperties": 50,
            "minProperties": 1
          },
          "target_attributes": {
            "type": "object",
            "allOf": [
              {
                "$ref": "#/components/schemas/access_target_rule_attributes"
              }
            ]
          }
        },
        "additionalProperties": false,
        "minProperties": 1
      },
      "access_target_rule_attributes": {
        "type": "object",
        "properties": {
          "hostname": {
            "type": "array",
            "items": {
              "minLength": 1,
              "type": "string"
            },
            "maxItems": 5000,
            "minItems": 1
          }
        },
        "additionalProperties": false,
        "maxProperties": 1,
        "minProperties": 1
      },
      "access_port": {
        "type": "integer"
      },
      "access_target_attributes": {
        "type": "object",
        "additionalProperties": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "deprecated": true
      },
      "access_protocol_infra_app": {
        "type": "string",
        "enum": [
          "SSH"
        ]
      },
      "access_infra_app_resp_embedded_policies": {
        "type": "object",
        "properties": {
          "policies": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_infra_policy_resp"
            }
          }
        }
      },
      "access_infra_policy_resp": {
        "type": "object",
        "properties": {
          "connection_rules": {
            "$ref": "#/components/schemas/access_connection_rules_infra"
          },
          "mfa_config": {
            "$ref": "#/components/schemas/access_infra_mfa_config"
          }
        },
        "allOf": [
          {
            "$ref": "#/components/schemas/access_base_policy_resp"
          }
        ]
      },
      "access_connection_rules_infra": {
        "type": "object",
        "properties": {
          "ssh": {
            "$ref": "#/components/schemas/access_connection_rules_ssh"
          }
        }
      },
      "access_connection_rules_ssh": {
        "type": "object",
        "properties": {
          "allow_email_alias": {
            "$ref": "#/components/schemas/access_allow_email_alias"
          },
          "capabilities": {
            "$ref": "#/components/schemas/access_ssh_capabilities"
          },
          "usernames": {
            "$ref": "#/components/schemas/access_usernames"
          }
        },
        "required": [
          "usernames"
        ]
      },
      "access_allow_email_alias": {
        "type": "boolean"
      },
      "access_ssh_capabilities": {
        "type": "object",
        "properties": {
          "exec": {
            "type": "boolean"
          },
          "local_port_forwarding": {
            "type": "boolean"
          },
          "sftp": {
            "type": "boolean"
          },
          "shell": {
            "type": "boolean"
          }
        },
        "additionalProperties": false,
        "nullable": true
      },
      "access_usernames": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "access_rdp_props": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_app_resp_embedded_target_criteria_self_hosted"
          },
          {
            "$ref": "#/components/schemas/access_self_hosted_props"
          },
          {
            "properties": {
              "type": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_type"
                  },
                  {
                    "type": "string"
                  }
                ]
              }
            },
            "type": "object"
          }
        ],
        "required": [
          "target_criteria"
        ]
      },
      "access_app_resp_embedded_target_criteria_self_hosted": {
        "type": "object",
        "properties": {
          "target_criteria": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_target_criteria_self_hosted_app"
            }
          }
        }
      },
      "access_target_criteria_self_hosted_app": {
        "allOf": [
          {
            "$ref": "#/components/schemas/access_target_criteria_base"
          },
          {
            "properties": {
              "protocol": {
                "type": "string",
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_protocol_self_hosted_app"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_protocol_self_hosted_app": {
        "type": "string",
        "enum": [
          "RDP"
        ]
      },
      "access_mcp_props": {
        "type": "object",
        "properties": {
          "allow_authenticate_via_warp": {
            "$ref": "#/components/schemas/access_allow_authenticate_via_warp-2"
          },
          "allowed_idps": {
            "$ref": "#/components/schemas/access_allowed_idps"
          },
          "assertion_alg": {
            "$ref": "#/components/schemas/access_assertion_alg"
          },
          "auto_redirect_to_identity": {
            "$ref": "#/components/schemas/access_auto_redirect_to_identity-2"
          },
          "custom_deny_message": {
            "$ref": "#/components/schemas/access_custom_deny_message"
          },
          "custom_deny_url": {
            "$ref": "#/components/schemas/access_custom_deny_url"
          },
          "custom_non_identity_deny_url": {
            "$ref": "#/components/schemas/access_custom_non_identity_deny_url"
          },
          "custom_pages": {
            "$ref": "#/components/schemas/access_custom_pages-2"
          },
          "destinations": {
            "$ref": "#/components/schemas/access_destinations"
          },
          "http_only_cookie_attribute": {
            "$ref": "#/components/schemas/access_http_only_cookie_attribute"
          },
          "logo_url": {
            "$ref": "#/components/schemas/access_logo_url"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "oauth_configuration": {
            "$ref": "#/components/schemas/access_oauth_configuration"
          },
          "options_preflight_bypass": {
            "$ref": "#/components/schemas/access_options_preflight_bypass"
          },
          "same_site_cookie_attribute": {
            "$ref": "#/components/schemas/access_same_site_cookie_attribute"
          },
          "scim_config": {
            "$ref": "#/components/schemas/access_scim_config"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration-2"
          },
          "tags": {
            "$ref": "#/components/schemas/access_tags-2"
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_type"
              },
              {
                "type": "string"
              }
            ]
          }
        },
        "required": [
          "type"
        ]
      },
      "access_mcp_portal_props": {
        "type": "object",
        "properties": {
          "allow_authenticate_via_warp": {
            "$ref": "#/components/schemas/access_allow_authenticate_via_warp-2"
          },
          "allowed_idps": {
            "$ref": "#/components/schemas/access_allowed_idps"
          },
          "assertion_alg": {
            "$ref": "#/components/schemas/access_assertion_alg"
          },
          "auto_redirect_to_identity": {
            "$ref": "#/components/schemas/access_auto_redirect_to_identity-2"
          },
          "custom_deny_message": {
            "$ref": "#/components/schemas/access_custom_deny_message"
          },
          "custom_deny_url": {
            "$ref": "#/components/schemas/access_custom_deny_url"
          },
          "custom_non_identity_deny_url": {
            "$ref": "#/components/schemas/access_custom_non_identity_deny_url"
          },
          "custom_pages": {
            "$ref": "#/components/schemas/access_custom_pages-2"
          },
          "destinations": {
            "$ref": "#/components/schemas/access_destinations"
          },
          "domain": {
            "$ref": "#/components/schemas/access_domain"
          },
          "http_only_cookie_attribute": {
            "$ref": "#/components/schemas/access_http_only_cookie_attribute"
          },
          "logo_url": {
            "$ref": "#/components/schemas/access_logo_url"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-8"
          },
          "oauth_configuration": {
            "$ref": "#/components/schemas/access_oauth_configuration"
          },
          "options_preflight_bypass": {
            "$ref": "#/components/schemas/access_options_preflight_bypass"
          },
          "same_site_cookie_attribute": {
            "$ref": "#/components/schemas/access_same_site_cookie_attribute"
          },
          "scim_config": {
            "$ref": "#/components/schemas/access_scim_config"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration-2"
          },
          "tags": {
            "$ref": "#/components/schemas/access_tags-2"
          },
          "type": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_type"
              },
              {
                "type": "string"
              }
            ]
          }
        },
        "required": [
          "type"
        ]
      },
      "access_api-response-common-failure": {
        "type": "object",
        "properties": {
          "errors": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_messages"
              }
            ],
            "minLength": 1
          },
          "messages": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_messages"
              }
            ]
          },
          "result": {
            "type": "object",
            "enum": [
              null
            ],
            "nullable": true
          },
          "success": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "access_app_request": {
        "anyOf": [
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_end_user_props"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_self_hosted_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_scim_config"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_saas_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_scim_config"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_ssh_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_scim_config"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_vnc_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_scim_config"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_app_launcher_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_warp_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_biso_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_proxy_endpoint_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_bookmark_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_infra_props"
              },
              {
                "$ref": "#/components/schemas/access_infra_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_rdp_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_mcp_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          },
          {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_mcp_portal_props"
              },
              {
                "$ref": "#/components/schemas/access_app_req_embedded_policies"
              }
            ],
            "type": "object"
          }
        ]
      },
      "access_app_req_embedded_policies": {
        "type": "object",
        "properties": {
          "policies": {
            "type": "array",
            "items": {
              "oneOf": [
                {
                  "$ref": "#/components/schemas/access_app_policy_link"
                },
                {
                  "allOf": [
                    {
                      "type": "string"
                    },
                    {
                      "$ref": "#/components/schemas/access_uuid-2"
                    }
                  ]
                },
                {
                  "allOf": [
                    {
                      "type": "object"
                    },
                    {
                      "properties": {
                        "id": {
                          "$ref": "#/components/schemas/access_uuid-2"
                        }
                      },
                      "type": "object"
                    },
                    {
                      "$ref": "#/components/schemas/access_app_policy_request"
                    }
                  ]
                }
              ]
            }
          }
        }
      },
      "access_app_policy_link": {
        "type": "object",
        "properties": {
          "account_id": {
            "$ref": "#/components/schemas/access_identifier"
          },
          "id": {
            "$ref": "#/components/schemas/access_uuid-2"
          },
          "precedence": {
            "$ref": "#/components/schemas/access_precedence"
          }
        }
      },
      "access_app_policy_request": {
        "type": "object",
        "allOf": [
          {
            "properties": {
              "precedence": {
                "$ref": "#/components/schemas/access_precedence"
              }
            },
            "type": "object"
          },
          {
            "$ref": "#/components/schemas/access_policy_req"
          }
        ]
      },
      "access_policy_req": {
        "type": "object",
        "properties": {
          "approval_groups": {
            "$ref": "#/components/schemas/access_approval_groups"
          },
          "approval_required": {
            "$ref": "#/components/schemas/access_approval_required"
          },
          "connection_rules": {
            "$ref": "#/components/schemas/access_connection_rules"
          },
          "isolation_required": {
            "$ref": "#/components/schemas/access_isolation_required"
          },
          "mfa_config": {
            "$ref": "#/components/schemas/access_mfa_config"
          },
          "purpose_justification_prompt": {
            "$ref": "#/components/schemas/access_purpose_justification_prompt"
          },
          "purpose_justification_required": {
            "$ref": "#/components/schemas/access_purpose_justification_required"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration-3"
          }
        },
        "allOf": [
          {
            "$ref": "#/components/schemas/access_base_policy_req"
          }
        ]
      },
      "access_base_policy_req": {
        "type": "object",
        "properties": {
          "decision": {
            "$ref": "#/components/schemas/access_decision"
          },
          "exclude": {
            "$ref": "#/components/schemas/access_exclude-2"
          },
          "include": {
            "$ref": "#/components/schemas/access_include-2"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-9"
          },
          "policy_resolution_account_id": {
            "$ref": "#/components/schemas/access_policy_resolution_account_id"
          },
          "require": {
            "$ref": "#/components/schemas/access_require-2"
          }
        },
        "required": [
          "name",
          "decision",
          "include"
        ]
      },
      "access_app_req_embedded_scim_config": {
        "type": "object",
        "properties": {
          "scim_config": {
            "$ref": "#/components/schemas/access_scim_config"
          }
        }
      },
      "access_infra_app_req_embedded_policies": {
        "type": "object",
        "properties": {
          "policies": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/access_infra_policy_req"
            }
          }
        }
      },
      "access_infra_policy_req": {
        "type": "object",
        "properties": {
          "connection_rules": {
            "$ref": "#/components/schemas/access_connection_rules_infra"
          },
          "mfa_config": {
            "$ref": "#/components/schemas/access_infra_mfa_config"
          }
        },
        "allOf": [
          {
            "$ref": "#/components/schemas/access_base_policy_req"
          }
        ]
      },
      "access_single_response-9": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-single"
          },
          {
            "properties": {
              "result": {
                "$ref": "#/components/schemas/access_app_response"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_api-response-single": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-common"
          }
        ]
      },
      "access_app_id": {
        "anyOf": [
          {
            "$ref": "#/components/schemas/access_identifier"
          },
          {
            "$ref": "#/components/schemas/access_uuid"
          }
        ]
      },
      "r2_account_identifier": {
        "type": "string",
        "maxLength": 32
      },
      "r2_bucket_location": {
        "type": "string",
        "enum": [
          "apac",
          "eeur",
          "enam",
          "weur",
          "wnam",
          "oc"
        ]
      },
      "r2_bucket_name": {
        "type": "string",
        "maxLength": 64,
        "minLength": 3,
        "pattern": "^[a-z0-9][a-z0-9-]*[a-z0-9]"
      },
      "r2_storage_class": {
        "type": "string",
        "default": "Standard",
        "enum": [
          "Standard",
          "InfrequentAccess"
        ]
      },
      "r2_v4_response": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/r2_errors"
          },
          "messages": {
            "$ref": "#/components/schemas/r2_messages"
          },
          "result": {
            "type": "object"
          },
          "success": {
            "type": "boolean",
            "enum": [
              true
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "r2_errors": {
        "type": "array",
        "items": {
          "properties": {
            "code": {
              "type": "integer",
              "minimum": 1000
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "code",
            "message"
          ],
          "type": "object",
          "uniqueItems": true
        }
      },
      "r2_messages": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "r2_bucket": {
        "type": "object",
        "properties": {
          "creation_date": {
            "type": "string"
          },
          "jurisdiction": {
            "$ref": "#/components/schemas/r2_jurisdiction"
          },
          "location": {
            "$ref": "#/components/schemas/r2_bucket_location"
          },
          "name": {
            "$ref": "#/components/schemas/r2_bucket_name"
          },
          "storage_class": {
            "$ref": "#/components/schemas/r2_storage_class"
          }
        }
      },
      "r2_jurisdiction": {
        "type": "string",
        "default": "default",
        "enum": [
          "default",
          "eu",
          "us",
          "fedramp",
          "fedramp-high"
        ]
      },
      "r2_v4_response_failure": {
        "type": "object",
        "properties": {
          "errors": {
            "$ref": "#/components/schemas/r2_errors"
          },
          "messages": {
            "$ref": "#/components/schemas/r2_messages"
          },
          "result": {
            "type": "object",
            "enum": [
              null
            ],
            "nullable": true
          },
          "success": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "r2_list_custom_domains_response": {
        "type": "object",
        "properties": {
          "domains": {
            "type": "array",
            "items": {
              "properties": {
                "ciphers": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "domain": {
                  "type": "string"
                },
                "enabled": {
                  "type": "boolean"
                },
                "minTLS": {
                  "type": "string",
                  "enum": [
                    "1.0",
                    "1.1",
                    "1.2",
                    "1.3"
                  ]
                },
                "status": {
                  "type": "object",
                  "properties": {
                    "ownership": {
                      "type": "string",
                      "enum": [
                        "pending",
                        "active",
                        "deactivated",
                        "blocked",
                        "error",
                        "unknown"
                      ]
                    },
                    "ssl": {
                      "type": "string",
                      "enum": [
                        "initializing",
                        "pending",
                        "active",
                        "deactivated",
                        "error",
                        "unknown"
                      ]
                    }
                  },
                  "required": [
                    "ssl",
                    "ownership"
                  ]
                },
                "zoneId": {
                  "type": "string"
                },
                "zoneName": {
                  "type": "string"
                }
              },
              "required": [
                "domain",
                "status",
                "enabled"
              ],
              "type": "object"
            }
          }
        },
        "required": [
          "domains"
        ]
      },
      "r2_managed_domain_response": {
        "type": "object",
        "properties": {
          "bucketId": {
            "type": "string",
            "maxLength": 32
          },
          "domain": {
            "type": "string"
          },
          "enabled": {
            "type": "boolean"
          }
        },
        "required": [
          "bucketId",
          "domain",
          "enabled"
        ]
      },
      "r2_r2_object": {
        "type": "object",
        "properties": {
          "custom_metadata": {
            "type": "object",
            "additionalProperties": {
              "type": "string"
            }
          },
          "etag": {
            "type": "string"
          },
          "http_metadata": {
            "$ref": "#/components/schemas/r2_r2_object_http_metadata"
          },
          "key": {
            "type": "string"
          },
          "last_modified": {
            "type": "string",
            "format": "date-time"
          },
          "size": {
            "type": "integer"
          },
          "ssec": {
            "type": "boolean"
          },
          "storage_class": {
            "$ref": "#/components/schemas/r2_storage_class"
          }
        }
      },
      "r2_r2_object_http_metadata": {
        "type": "object",
        "properties": {
          "cacheControl": {
            "type": "string"
          },
          "cacheExpiry": {
            "type": "string",
            "format": "date-time"
          },
          "contentDisposition": {
            "type": "string"
          },
          "contentEncoding": {
            "type": "string"
          },
          "contentLanguage": {
            "type": "string"
          },
          "contentType": {
            "type": "string"
          }
        }
      },
      "r2_r2_list_objects_result_info": {
        "type": "object",
        "properties": {
          "cursor": {
            "type": "string"
          },
          "delimited": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "is_truncated": {
            "type": "boolean"
          },
          "per_page": {
            "type": "integer"
          }
        }
      },
      "access_response_collection-9": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/access_reusable_policy_resp"
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_reusable_policy_resp": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_policy_resp"
          },
          {
            "properties": {
              "account_id": {
                "$ref": "#/components/schemas/access_identifier"
              },
              "app_count": {
                "$ref": "#/components/schemas/access_app_count"
              },
              "reusable": {
                "type": "boolean",
                "enum": [
                  true
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_app_count": {
        "type": "integer"
      },
      "access_single_response-11": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-single"
          },
          {
            "properties": {
              "result": {
                "$ref": "#/components/schemas/access_reusable_policy_resp"
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_script_name": {
        "type": "string",
        "pattern": "^[a-z0-9_][a-z0-9-_]*$"
      },
      "workers_multipart-script-metadata": {
        "type": "object",
        "properties": {
          "assets": {
            "$ref": "#/components/schemas/workers_assets-2"
          },
          "bindings": {
            "$ref": "#/components/schemas/workers_bindings"
          },
          "body_part": {
            "type": "string"
          },
          "cache_options": {
            "$ref": "#/components/schemas/workers_cache_options"
          },
          "code_update_strategy": {
            "oneOf": [
              {
                "$ref": "#/components/schemas/workers_code_update_strategy"
              },
              {
                "enum": [
                  null
                ],
                "nullable": true,
                "type": "object"
              }
            ]
          },
          "compatibility_date": {
            "$ref": "#/components/schemas/workers_compatibility_date"
          },
          "compatibility_flags": {
            "$ref": "#/components/schemas/workers_compatibility_flags"
          },
          "exports": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_exports_config_map"
              }
            ],
            "writeOnly": true
          },
          "exports_reconciliation": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_exports_reconciliation_result"
              }
            ]
          },
          "keep_assets": {
            "type": "boolean"
          },
          "keep_bindings": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "limits": {
            "$ref": "#/components/schemas/workers_limits"
          },
          "logpush": {
            "$ref": "#/components/schemas/workers_logpush"
          },
          "main_module": {
            "type": "string"
          },
          "migrations": {
            "oneOf": [
              {
                "$ref": "#/components/schemas/workers_single_step_migrations"
              },
              {
                "$ref": "#/components/schemas/workers_multiple_step_migrations"
              }
            ],
            "writeOnly": true
          },
          "observability": {
            "$ref": "#/components/schemas/workers_observability-2"
          },
          "package_dependencies": {
            "type": "array",
            "items": {
              "properties": {
                "installedVersion": {
                  "type": "string"
                },
                "name": {
                  "type": "string"
                },
                "packageJsonVersion": {
                  "type": "string"
                }
              },
              "required": [
                "name",
                "packageJsonVersion",
                "installedVersion"
              ],
              "type": "object"
            }
          },
          "placement": {
            "$ref": "#/components/schemas/workers_placement_info"
          },
          "tags": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "tail_consumers": {
            "$ref": "#/components/schemas/workers_tail_consumers"
          },
          "usage_model": {
            "$ref": "#/components/schemas/workers_usage_model"
          }
        }
      },
      "workers_assets-2": {
        "type": "object",
        "properties": {
          "config": {
            "type": "object",
            "properties": {
              "_headers": {
                "type": "string"
              },
              "_redirects": {
                "type": "string"
              },
              "base_path": {
                "type": "string",
                "default": "/",
                "nullable": true
              },
              "html_handling": {
                "type": "string",
                "enum": [
                  "auto-trailing-slash",
                  "force-trailing-slash",
                  "drop-trailing-slash",
                  "none"
                ]
              },
              "not_found_handling": {
                "type": "string",
                "enum": [
                  "none",
                  "404-page",
                  "single-page-application"
                ]
              },
              "run_worker_first": {
                "oneOf": [
                  {
                    "items": {
                      "type": "string"
                    },
                    "type": "array"
                  },
                  {
                    "type": "boolean"
                  }
                ]
              },
              "serve_directly": {
                "type": "boolean",
                "deprecated": true
              }
            }
          },
          "jwt": {
            "type": "string"
          }
        }
      },
      "workers_bindings": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/workers_binding_item"
        }
      },
      "workers_binding_item": {
        "type": "object",
        "discriminator": {
          "mapping": {
            "ai": "#/components/schemas/workers_binding_kind_ai",
            "ai_search": "#/components/schemas/workers_binding_kind_ai_search",
            "ai_search_namespace": "#/components/schemas/workers_binding_kind_ai_search_namespace",
            "analytics_engine": "#/components/schemas/workers_binding_kind_analytics_engine",
            "artifacts": "#/components/schemas/workers_binding_kind_artifacts",
            "assets": "#/components/schemas/workers_binding_kind_assets",
            "browser": "#/components/schemas/workers_binding_kind_browser",
            "d1": "#/components/schemas/workers_binding_kind_d1",
            "data_blob": "#/components/schemas/workers_binding_kind_data_blob",
            "dispatch_namespace": "#/components/schemas/workers_binding_kind_dispatch_namespace",
            "durable_object_namespace": "#/components/schemas/workers_binding_kind_durable_object_namespace",
            "federated_credential": "#/components/schemas/workers_binding_kind_federated_credential",
            "flagship": "#/components/schemas/workers_binding_kind_flagship",
            "hyperdrive": "#/components/schemas/workers_binding_kind_hyperdrive",
            "images": "#/components/schemas/workers_binding_kind_images",
            "inherit": "#/components/schemas/workers_binding_kind_inherit",
            "json": "#/components/schemas/workers_binding_kind_json",
            "k2": "#/components/schemas/workers_binding_kind_k2",
            "kv_namespace": "#/components/schemas/workers_binding_kind_kv_namespace",
            "media": "#/components/schemas/workers_binding_kind_media",
            "messaging": "#/components/schemas/workers_binding_kind_messaging",
            "mtls_certificate": "#/components/schemas/workers_binding_kind_mtls_certificate",
            "oidc_token": "#/components/schemas/workers_binding_kind_oidc_token",
            "pipelines": "#/components/schemas/workers_binding_kind_pipelines",
            "plain_text": "#/components/schemas/workers_binding_kind_plain_text",
            "queue": "#/components/schemas/workers_binding_kind_queue",
            "r2_bucket": "#/components/schemas/workers_binding_kind_r2_bucket",
            "ratelimit": "#/components/schemas/workers_binding_kind_ratelimit",
            "secret_key": "#/components/schemas/workers_binding_kind_secret_key",
            "secret_text": "#/components/schemas/workers_binding_kind_secret_text",
            "secrets_store_secret": "#/components/schemas/workers_binding_kind_secrets_store_secret",
            "send_email": "#/components/schemas/workers_binding_kind_send_email",
            "service": "#/components/schemas/workers_binding_kind_service",
            "text_blob": "#/components/schemas/workers_binding_kind_text_blob",
            "vectorize": "#/components/schemas/workers_binding_kind_vectorize",
            "version_metadata": "#/components/schemas/workers_binding_kind_version_metadata",
            "vpc_network": "#/components/schemas/workers_binding_kind_vpc_network",
            "vpc_service": "#/components/schemas/workers_binding_kind_vpc_service",
            "wasm_module": "#/components/schemas/workers_binding_kind_wasm_module",
            "worker_loader": "#/components/schemas/workers_binding_kind_worker_loader",
            "workflow": "#/components/schemas/workers_binding_kind_workflow"
          },
          "propertyName": "type"
        },
        "oneOf": [
          {
            "$ref": "#/components/schemas/workers_binding_kind_ai"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_ai_search"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_ai_search_namespace"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_messaging"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_analytics_engine"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_artifacts"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_assets"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_browser"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_d1"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_data_blob"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_dispatch_namespace"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_durable_object_namespace"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_hyperdrive"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_inherit"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_images"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_json"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_kv_namespace"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_media"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_mtls_certificate"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_plain_text"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_pipelines"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_k2"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_queue"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_ratelimit"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_r2_bucket"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_secret_text"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_send_email"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_service"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_text_blob"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_vectorize"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_version_metadata"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_secrets_store_secret"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_flagship"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_secret_key"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_workflow"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_wasm_module"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_vpc_service"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_vpc_network"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_worker_loader"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_oidc_token"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential"
          }
        ]
      },
      "workers_binding_kind_ai": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "ai"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_name": {
        "type": "string"
      },
      "workers_binding_kind_ai_search": {
        "type": "object",
        "properties": {
          "instance_name": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "ai_search"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "instance_name"
        ]
      },
      "workers_binding_kind_ai_search_namespace": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "ai_search_namespace"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "namespace"
        ]
      },
      "workers_binding_kind_messaging": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "messaging"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "namespace"
        ]
      },
      "workers_binding_kind_analytics_engine": {
        "type": "object",
        "properties": {
          "dataset": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "analytics_engine"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "dataset"
        ]
      },
      "workers_binding_kind_artifacts": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace": {
            "type": "string",
            "maxLength": 63,
            "minLength": 2,
            "pattern": "^[a-zA-Z0-9]([a-zA-Z0-9._-]*[a-zA-Z0-9._])?$"
          },
          "type": {
            "type": "string",
            "enum": [
              "artifacts"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "namespace"
        ]
      },
      "workers_binding_kind_assets": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "assets"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_browser": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "browser"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_d1": {
        "type": "object",
        "properties": {
          "database_id": {
            "type": "string"
          },
          "id": {
            "type": "string",
            "deprecated": true
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "d1"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "database_id"
        ]
      },
      "workers_binding_kind_data_blob": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "part": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "data_blob"
            ],
            "deprecated": true
          }
        },
        "required": [
          "name",
          "type",
          "part"
        ]
      },
      "workers_binding_kind_dispatch_namespace": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace": {
            "type": "string"
          },
          "outbound": {
            "type": "object",
            "properties": {
              "params": {
                "type": "array",
                "items": {
                  "properties": {
                    "name": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "name"
                  ],
                  "type": "object"
                }
              },
              "worker": {
                "type": "object",
                "properties": {
                  "entrypoint": {
                    "type": "string"
                  },
                  "environment": {
                    "type": "string"
                  },
                  "service": {
                    "type": "string"
                  }
                }
              }
            }
          },
          "type": {
            "type": "string",
            "enum": [
              "dispatch_namespace"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "namespace"
        ]
      },
      "workers_binding_kind_durable_object_namespace": {
        "type": "object",
        "properties": {
          "class_name": {
            "type": "string"
          },
          "dispatch_namespace": {
            "type": "string"
          },
          "environment": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace_id": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_namespace_identifier"
              },
              {
                "type": "string"
              }
            ]
          },
          "script_name": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "durable_object_namespace"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_namespace_identifier": {
        "type": "string",
        "maxLength": 32
      },
      "workers_binding_kind_hyperdrive": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "hyperdrive"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "id"
        ]
      },
      "workers_binding_kind_inherit": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string"
          },
          "old_name": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "inherit"
            ]
          },
          "version_id": {
            "type": "string",
            "default": "latest"
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_images": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "images"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_json": {
        "type": "object",
        "properties": {
          "json": {
            "type": "object"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "json"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "json"
        ]
      },
      "workers_binding_kind_kv_namespace": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace_id": {
            "$ref": "#/components/schemas/workers_namespace_identifier"
          },
          "type": {
            "type": "string",
            "enum": [
              "kv_namespace"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "namespace_id"
        ]
      },
      "workers_binding_kind_media": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "media"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_mtls_certificate": {
        "type": "object",
        "properties": {
          "certificate_id": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "mtls_certificate"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "certificate_id"
        ]
      },
      "workers_binding_kind_plain_text": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "text": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "plain_text"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "text"
        ]
      },
      "workers_binding_kind_pipelines": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "pipeline": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "pipelines"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "pipeline"
        ]
      },
      "workers_binding_kind_k2": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "stream": {
            "type": "string",
            "pattern": "^[a-f0-9]{32}$"
          },
          "type": {
            "type": "string",
            "enum": [
              "k2"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "stream"
        ]
      },
      "workers_binding_kind_queue": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "queue_name": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "queue"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "queue_name"
        ]
      },
      "workers_binding_kind_ratelimit": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "namespace_id": {
            "type": "string"
          },
          "simple": {
            "type": "object",
            "properties": {
              "limit": {
                "type": "number"
              },
              "mitigation_timeout": {
                "type": "integer"
              },
              "period": {
                "type": "integer"
              }
            },
            "required": [
              "limit",
              "period"
            ]
          },
          "type": {
            "type": "string",
            "enum": [
              "ratelimit"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "namespace_id",
          "simple"
        ]
      },
      "workers_binding_kind_r2_bucket": {
        "type": "object",
        "properties": {
          "bucket_name": {
            "type": "string"
          },
          "jurisdiction": {
            "type": "string",
            "enum": [
              "eu",
              "fedramp",
              "fedramp-high",
              "us"
            ]
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "r2_bucket"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "bucket_name"
        ]
      },
      "workers_binding_kind_secret_text": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "text": {
            "type": "string",
            "writeOnly": true
          },
          "type": {
            "type": "string",
            "enum": [
              "secret_text"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "text"
        ]
      },
      "workers_binding_kind_send_email": {
        "type": "object",
        "properties": {
          "allowed_destination_addresses": {
            "type": "array",
            "items": {
              "format": "email",
              "type": "string"
            }
          },
          "allowed_sender_addresses": {
            "type": "array",
            "items": {
              "format": "email",
              "type": "string"
            }
          },
          "destination_address": {
            "type": "string",
            "format": "email"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "send_email"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_service": {
        "type": "object",
        "properties": {
          "entrypoint": {
            "type": "string"
          },
          "environment": {
            "type": "string",
            "default": "production"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "service": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "service"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "service"
        ]
      },
      "workers_binding_kind_text_blob": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "part": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "text_blob"
            ],
            "deprecated": true
          }
        },
        "required": [
          "name",
          "type",
          "part"
        ]
      },
      "workers_binding_kind_vectorize": {
        "type": "object",
        "properties": {
          "index_name": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "vectorize"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "index_name"
        ]
      },
      "workers_binding_kind_version_metadata": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "version_metadata"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_secrets_store_secret": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "secret_name": {
            "type": "string"
          },
          "store_id": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "secrets_store_secret"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "store_id",
          "secret_name"
        ]
      },
      "workers_binding_kind_flagship": {
        "type": "object",
        "properties": {
          "app_id": {
            "type": "string",
            "maxLength": 128
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "flagship"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "app_id"
        ]
      },
      "workers_binding_kind_secret_key": {
        "type": "object",
        "properties": {
          "algorithm": {
            "type": "object"
          },
          "format": {
            "type": "string",
            "enum": [
              "raw",
              "pkcs8",
              "spki",
              "jwk"
            ]
          },
          "key_base64": {
            "type": "string",
            "writeOnly": true
          },
          "key_jwk": {
            "type": "object",
            "writeOnly": true
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "secret_key"
            ]
          },
          "usages": {
            "type": "array",
            "items": {
              "enum": [
                "encrypt",
                "decrypt",
                "sign",
                "verify",
                "deriveKey",
                "deriveBits",
                "wrapKey",
                "unwrapKey"
              ],
              "type": "string"
            }
          }
        },
        "required": [
          "name",
          "type",
          "format",
          "algorithm",
          "usages"
        ]
      },
      "workers_binding_kind_workflow": {
        "type": "object",
        "properties": {
          "class_name": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "script_name": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "workflow"
            ]
          },
          "workflow_name": {
            "type": "string"
          }
        },
        "required": [
          "name",
          "type",
          "workflow_name"
        ]
      },
      "workers_binding_kind_wasm_module": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "part": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "wasm_module"
            ],
            "deprecated": true
          }
        },
        "required": [
          "name",
          "type",
          "part"
        ]
      },
      "workers_binding_kind_vpc_service": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "service_id": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "vpc_service"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "service_id"
        ]
      },
      "workers_binding_kind_vpc_network": {
        "type": "object",
        "properties": {
          "identity": {
            "type": "string",
            "enum": [
              "runtime-email-alpha"
            ]
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "network_id": {
            "type": "string"
          },
          "tunnel_id": {
            "type": "string"
          },
          "type": {
            "type": "string",
            "enum": [
              "vpc_network"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_worker_loader": {
        "type": "object",
        "properties": {
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "type": {
            "type": "string",
            "enum": [
              "worker_loader"
            ]
          }
        },
        "required": [
          "name",
          "type"
        ]
      },
      "workers_binding_kind_oidc_token": {
        "type": "object",
        "properties": {
          "alg": {
            "type": "string",
            "enum": [
              "ES256",
              "RS256"
            ]
          },
          "audience": {
            "type": "string",
            "maxLength": 2048,
            "minLength": 1
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "typ": {
            "type": "string",
            "enum": [
              "JWT",
              "oauth-wag+jwt"
            ]
          },
          "type": {
            "type": "string",
            "enum": [
              "oidc_token"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "audience"
        ]
      },
      "workers_binding_kind_federated_credential": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_aws"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_gcp"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_anthropic"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_openai"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_azure"
          }
        ]
      },
      "workers_binding_kind_federated_credential_aws": {
        "type": "object",
        "properties": {
          "audience": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_federated_credential_audience"
              }
            ]
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "provider": {
            "type": "string",
            "enum": [
              "aws"
            ]
          },
          "region": {
            "type": "string"
          },
          "role_arn": {
            "type": "string"
          },
          "type": {
            "$ref": "#/components/schemas/workers_federated_credential_type"
          }
        },
        "required": [
          "name",
          "type",
          "provider",
          "role_arn",
          "region"
        ]
      },
      "workers_federated_credential_audience": {
        "type": "string",
        "maxLength": 2048,
        "minLength": 1
      },
      "workers_federated_credential_type": {
        "type": "string",
        "enum": [
          "federated_credential"
        ]
      },
      "workers_binding_kind_federated_credential_gcp": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_gcp_access_token"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_federated_credential_gcp_cloud_run"
          }
        ]
      },
      "workers_binding_kind_federated_credential_gcp_access_token": {
        "type": "object",
        "properties": {
          "audience": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_federated_credential_audience"
              }
            ]
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "provider": {
            "$ref": "#/components/schemas/workers_federated_credential_gcp_provider"
          },
          "scopes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "maxItems": 20,
            "minItems": 1
          },
          "service_account": {
            "type": "string"
          },
          "subject": {
            "type": "string"
          },
          "type": {
            "$ref": "#/components/schemas/workers_federated_credential_type"
          },
          "workload_identity_provider": {
            "$ref": "#/components/schemas/workers_federated_credential_gcp_workload_identity_provider"
          }
        },
        "anyOf": [
          {
            "not": {
              "required": [
                "subject"
              ],
              "type": "object"
            },
            "type": "object"
          },
          {
            "required": [
              "service_account",
              "scopes"
            ],
            "type": "object"
          }
        ],
        "not": {
          "required": [
            "target_url"
          ],
          "type": "object"
        },
        "required": [
          "name",
          "type",
          "provider",
          "workload_identity_provider"
        ]
      },
      "workers_federated_credential_gcp_provider": {
        "type": "string",
        "enum": [
          "gcp"
        ]
      },
      "workers_federated_credential_gcp_workload_identity_provider": {
        "type": "string"
      },
      "workers_binding_kind_federated_credential_gcp_cloud_run": {
        "type": "object",
        "properties": {
          "audience": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_federated_credential_audience"
              }
            ]
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "provider": {
            "$ref": "#/components/schemas/workers_federated_credential_gcp_provider"
          },
          "service_account": {
            "type": "string"
          },
          "target_url": {
            "type": "string",
            "maxLength": 261
          },
          "type": {
            "$ref": "#/components/schemas/workers_federated_credential_type"
          },
          "workload_identity_provider": {
            "$ref": "#/components/schemas/workers_federated_credential_gcp_workload_identity_provider"
          }
        },
        "not": {
          "anyOf": [
            {
              "required": [
                "scopes"
              ],
              "type": "object"
            },
            {
              "required": [
                "subject"
              ],
              "type": "object"
            }
          ],
          "type": "object"
        },
        "required": [
          "name",
          "type",
          "provider",
          "workload_identity_provider",
          "service_account",
          "target_url"
        ]
      },
      "workers_binding_kind_federated_credential_anthropic": {
        "type": "object",
        "properties": {
          "audience": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_federated_credential_audience"
              }
            ]
          },
          "federation_rule_id": {
            "type": "string",
            "maxLength": 128
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "organization_id": {
            "type": "string"
          },
          "provider": {
            "type": "string",
            "enum": [
              "anthropic"
            ]
          },
          "service_account_id": {
            "type": "string",
            "maxLength": 128
          },
          "type": {
            "$ref": "#/components/schemas/workers_federated_credential_type"
          },
          "workspace_id": {
            "type": "string",
            "maxLength": 128
          }
        },
        "required": [
          "name",
          "type",
          "provider",
          "organization_id",
          "federation_rule_id"
        ]
      },
      "workers_binding_kind_federated_credential_openai": {
        "type": "object",
        "properties": {
          "audience": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_federated_credential_audience"
              }
            ]
          },
          "identity_provider_id": {
            "type": "string",
            "maxLength": 128,
            "minLength": 1
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "provider": {
            "type": "string",
            "enum": [
              "openai"
            ]
          },
          "service_account_id": {
            "type": "string",
            "maxLength": 128,
            "minLength": 1
          },
          "type": {
            "$ref": "#/components/schemas/workers_federated_credential_type"
          }
        },
        "required": [
          "name",
          "type",
          "provider",
          "identity_provider_id",
          "service_account_id"
        ]
      },
      "workers_binding_kind_federated_credential_azure": {
        "type": "object",
        "properties": {
          "audience": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_federated_credential_audience"
              }
            ]
          },
          "client_id": {
            "type": "string"
          },
          "name": {
            "$ref": "#/components/schemas/workers_binding_name"
          },
          "provider": {
            "type": "string",
            "enum": [
              "azure"
            ]
          },
          "tenant_id": {
            "type": "string"
          },
          "type": {
            "$ref": "#/components/schemas/workers_federated_credential_type"
          }
        },
        "required": [
          "name",
          "type",
          "provider",
          "tenant_id",
          "client_id"
        ]
      },
      "workers_cache_options": {
        "type": "object",
        "properties": {
          "cross_version_cache": {
            "type": "boolean",
            "default": false
          },
          "enabled": {
            "type": "boolean",
            "default": false
          }
        },
        "additionalProperties": false,
        "required": [
          "enabled"
        ]
      },
      "workers_code_update_strategy": {
        "oneOf": [
          {
            "additionalProperties": false,
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "immediate"
                ]
              }
            },
            "required": [
              "mode"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "max_delay": {
                "type": "number",
                "maximum": 86400,
                "minimum": 0,
                "multipleOf": 0.001,
                "nullable": true
              },
              "mode": {
                "type": "string",
                "enum": [
                  "deferred"
                ]
              }
            },
            "required": [
              "mode"
            ],
            "type": "object"
          }
        ]
      },
      "workers_compatibility_date": {
        "type": "string"
      },
      "workers_compatibility_flags": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/workers_compatibility_flag"
        },
        "default": []
      },
      "workers_compatibility_flag": {
        "type": "string"
      },
      "workers_exports_config_map": {
        "type": "object",
        "additionalProperties": {
          "$ref": "#/components/schemas/workers_export_config"
        },
        "maxProperties": 100
      },
      "workers_export_config": {
        "discriminator": {
          "mapping": {
            "durable-object": "#/components/schemas/workers_durable_object_export_variants",
            "worker": "#/components/schemas/workers_worker_export"
          },
          "propertyName": "type"
        },
        "oneOf": [
          {
            "$ref": "#/components/schemas/workers_worker_export"
          },
          {
            "$ref": "#/components/schemas/workers_durable_object_export_variants"
          }
        ]
      },
      "workers_worker_export": {
        "type": "object",
        "properties": {
          "cache": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_entrypoint_cache_options"
              }
            ]
          },
          "state": {
            "type": "string",
            "default": "created",
            "enum": [
              "created"
            ]
          },
          "type": {
            "type": "string",
            "enum": [
              "worker"
            ]
          }
        },
        "additionalProperties": false,
        "required": [
          "type"
        ]
      },
      "workers_entrypoint_cache_options": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean"
          }
        },
        "additionalProperties": false,
        "required": [
          "enabled"
        ]
      },
      "workers_durable_object_export_variants": {
        "oneOf": [
          {
            "$ref": "#/components/schemas/workers_durable_object_export"
          },
          {
            "$ref": "#/components/schemas/workers_durable_object_deleted_export"
          },
          {
            "$ref": "#/components/schemas/workers_durable_object_renamed_export"
          },
          {
            "$ref": "#/components/schemas/workers_durable_object_transferred_export"
          },
          {
            "$ref": "#/components/schemas/workers_durable_object_expecting_transfer_export"
          }
        ]
      },
      "workers_durable_object_export": {
        "type": "object",
        "properties": {
          "container": {
            "type": "string",
            "maxLength": 128
          },
          "state": {
            "type": "string",
            "default": "created",
            "enum": [
              "created"
            ]
          },
          "storage": {
            "$ref": "#/components/schemas/workers_export_storage"
          },
          "type": {
            "type": "string",
            "enum": [
              "durable-object"
            ]
          }
        },
        "additionalProperties": false,
        "required": [
          "type",
          "storage"
        ]
      },
      "workers_export_storage": {
        "type": "string",
        "enum": [
          "sqlite",
          "legacy-kv"
        ]
      },
      "workers_durable_object_deleted_export": {
        "type": "object",
        "properties": {
          "state": {
            "type": "string",
            "enum": [
              "deleted"
            ]
          },
          "type": {
            "type": "string",
            "enum": [
              "durable-object"
            ]
          }
        },
        "additionalProperties": false,
        "required": [
          "type",
          "state"
        ]
      },
      "workers_durable_object_renamed_export": {
        "type": "object",
        "properties": {
          "renamed_to": {
            "type": "string",
            "maxLength": 128,
            "writeOnly": true
          },
          "state": {
            "type": "string",
            "enum": [
              "renamed"
            ]
          },
          "type": {
            "type": "string",
            "enum": [
              "durable-object"
            ]
          }
        },
        "additionalProperties": false,
        "required": [
          "type",
          "state",
          "renamed_to"
        ]
      },
      "workers_durable_object_transferred_export": {
        "type": "object",
        "properties": {
          "state": {
            "type": "string",
            "enum": [
              "transferred"
            ]
          },
          "transferred_to": {
            "type": "string",
            "maxLength": 128,
            "writeOnly": true
          },
          "type": {
            "type": "string",
            "enum": [
              "durable-object"
            ]
          }
        },
        "additionalProperties": false,
        "required": [
          "type",
          "state",
          "transferred_to"
        ]
      },
      "workers_durable_object_expecting_transfer_export": {
        "type": "object",
        "properties": {
          "container": {
            "type": "string",
            "maxLength": 128
          },
          "state": {
            "type": "string",
            "enum": [
              "expecting-transfer"
            ]
          },
          "storage": {
            "$ref": "#/components/schemas/workers_export_storage"
          },
          "transfer_from": {
            "type": "string",
            "maxLength": 128
          },
          "type": {
            "type": "string",
            "enum": [
              "durable-object"
            ]
          }
        },
        "additionalProperties": false,
        "required": [
          "type",
          "state",
          "storage",
          "transfer_from"
        ]
      },
      "workers_exports_reconciliation_result": {
        "type": "object",
        "properties": {
          "created": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "deleted": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "info": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/workers_exports_reconciliation_info"
            }
          },
          "removable_entries": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "renamed": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/workers_exports_reconciliation_rename"
            }
          },
          "transfer_pending": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/workers_exports_reconciliation_transfer_pending"
            }
          },
          "transferred": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/workers_exports_reconciliation_transfer"
            }
          },
          "updated": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "warnings": {
            "type": "array",
            "items": {
              "$ref": "#/components/schemas/workers_exports_reconciliation_warning"
            }
          }
        },
        "readOnly": true,
        "required": [
          "created",
          "updated",
          "deleted",
          "renamed",
          "transferred",
          "transfer_pending",
          "warnings",
          "info",
          "removable_entries"
        ]
      },
      "workers_exports_reconciliation_info": {
        "type": "object",
        "properties": {
          "class": {
            "type": "string"
          },
          "message": {
            "type": "string"
          },
          "namespace_id": {
            "type": "string",
            "format": "uuid"
          },
          "referencing_scripts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "scenario": {
            "$ref": "#/components/schemas/workers_exports_reconciliation_scenario"
          }
        },
        "required": [
          "class",
          "scenario",
          "message"
        ]
      },
      "workers_exports_reconciliation_scenario": {
        "type": "string",
        "enum": [
          "code_class_not_in_exports",
          "provisioned_class_missing_from_config",
          "config_export_not_in_code",
          "config_references_nonexistent_class",
          "orphaned_provisioned_namespace",
          "storage_type_mismatch",
          "free_tier_requires_sqlite",
          "invalid_export",
          "tombstone_delete_class_still_in_code",
          "tombstone_delete_blocked_by_external_bindings",
          "tombstone_renamed_to_occupied",
          "transferred_pending_not_found",
          "transferred_target_missing",
          "transferred_target_mismatch",
          "phase_one_transfer_source_missing",
          "phase_one_transfer_source_namespace_missing",
          "phase_one_transfer_target_class_provisioned",
          "phase_one_transfer_after_commit_mismatch",
          "phase_one_transfer_duplicate",
          "phase_one_transfer_target_in_dispatch_namespace",
          "phase_one_transfer_source_in_dispatch_namespace",
          "transferred_source_in_dispatch_namespace",
          "transferred_target_in_dispatch_namespace",
          "container_undeclared_reference",
          "container_class_not_durable_object",
          "container_wiring_inconsistent",
          "container_multiple_durable_objects",
          "transfer_container_parity_mismatch",
          "transfer_container_parity_mismatch_on_commit",
          "tombstone_class_still_in_code",
          "stale_tombstone",
          "transfer_receive_already_applied",
          "transfer_receive_cleanup_complete"
        ]
      },
      "workers_exports_reconciliation_rename": {
        "type": "object",
        "properties": {
          "from": {
            "type": "string"
          },
          "to": {
            "type": "string"
          }
        },
        "required": [
          "from",
          "to"
        ]
      },
      "workers_exports_reconciliation_transfer_pending": {
        "type": "object",
        "properties": {
          "class": {
            "type": "string"
          },
          "from": {
            "type": "string"
          }
        },
        "required": [
          "class",
          "from"
        ]
      },
      "workers_exports_reconciliation_transfer": {
        "type": "object",
        "properties": {
          "class": {
            "type": "string"
          },
          "phase": {
            "type": "string",
            "enum": [
              "committed"
            ]
          },
          "to": {
            "type": "string"
          }
        },
        "required": [
          "class",
          "to",
          "phase"
        ]
      },
      "workers_exports_reconciliation_warning": {
        "type": "object",
        "properties": {
          "class": {
            "type": "string"
          },
          "message": {
            "type": "string"
          },
          "namespace_id": {
            "type": "string",
            "format": "uuid"
          },
          "scenario": {
            "$ref": "#/components/schemas/workers_exports_reconciliation_scenario"
          }
        },
        "required": [
          "class",
          "scenario",
          "message"
        ]
      },
      "workers_limits": {
        "type": "object",
        "properties": {
          "cpu_ms": {
            "type": "integer"
          },
          "subrequests": {
            "type": "integer"
          }
        }
      },
      "workers_logpush": {
        "type": "boolean",
        "default": false
      },
      "workers_single_step_migrations": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_migration_tag_conditions"
          },
          {
            "$ref": "#/components/schemas/workers_migration_step"
          }
        ]
      },
      "workers_migration_tag_conditions": {
        "type": "object",
        "properties": {
          "new_tag": {
            "type": "string",
            "writeOnly": true
          },
          "old_tag": {
            "type": "string",
            "writeOnly": true
          }
        }
      },
      "workers_migration_step": {
        "type": "object",
        "properties": {
          "deleted_classes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "writeOnly": true
          },
          "new_classes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "writeOnly": true
          },
          "new_sqlite_classes": {
            "type": "array",
            "items": {
              "type": "string"
            },
            "writeOnly": true
          },
          "renamed_classes": {
            "type": "array",
            "items": {
              "properties": {
                "from": {
                  "type": "string",
                  "writeOnly": true
                },
                "to": {
                  "type": "string",
                  "writeOnly": true
                }
              },
              "type": "object"
            },
            "writeOnly": true
          },
          "transferred_classes": {
            "type": "array",
            "items": {
              "properties": {
                "from": {
                  "type": "string",
                  "writeOnly": true
                },
                "from_script": {
                  "type": "string",
                  "writeOnly": true
                },
                "to": {
                  "type": "string",
                  "writeOnly": true
                }
              },
              "type": "object"
            },
            "writeOnly": true
          }
        }
      },
      "workers_multiple_step_migrations": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_migration_tag_conditions"
          },
          {
            "properties": {
              "steps": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/workers_migration_step"
                },
                "writeOnly": true
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_observability-2": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean"
          },
          "head_sampling_rate": {
            "type": "number",
            "nullable": true
          },
          "issues": {
            "type": "object",
            "nullable": true,
            "properties": {
              "enabled": {
                "type": "boolean"
              }
            }
          },
          "logs": {
            "type": "object",
            "nullable": true,
            "properties": {
              "destinations": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "enabled": {
                "type": "boolean"
              },
              "head_sampling_rate": {
                "type": "number",
                "nullable": true
              },
              "invocation_logs": {
                "type": "boolean"
              },
              "persist": {
                "type": "boolean",
                "default": true
              }
            },
            "required": [
              "enabled",
              "invocation_logs"
            ]
          },
          "redact_query_string": {
            "type": "boolean",
            "default": false
          },
          "traces": {
            "type": "object",
            "nullable": true,
            "properties": {
              "destinations": {
                "type": "array",
                "items": {
                  "type": "string"
                }
              },
              "enabled": {
                "type": "boolean"
              },
              "head_sampling_rate": {
                "type": "number",
                "nullable": true
              },
              "persist": {
                "type": "boolean",
                "default": true
              },
              "propagation_policy": {
                "type": "string",
                "enum": [
                  "authenticated",
                  "accept",
                  null
                ],
                "nullable": true
              }
            }
          }
        },
        "required": [
          "enabled"
        ]
      },
      "workers_placement_info": {
        "type": "object",
        "allOf": [
          {
            "oneOf": [
              {
                "properties": {
                  "mode": {
                    "type": "string",
                    "enum": [
                      "smart"
                    ]
                  }
                },
                "required": [
                  "mode"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "region": {
                    "type": "string"
                  }
                },
                "required": [
                  "region"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "hostname": {
                    "type": "string"
                  }
                },
                "required": [
                  "hostname"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "host": {
                    "type": "string"
                  }
                },
                "required": [
                  "host"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "mode": {
                    "type": "string",
                    "enum": [
                      "targeted"
                    ]
                  },
                  "region": {
                    "type": "string"
                  }
                },
                "required": [
                  "mode",
                  "region"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "hostname": {
                    "type": "string"
                  },
                  "mode": {
                    "type": "string",
                    "enum": [
                      "targeted"
                    ]
                  }
                },
                "required": [
                  "mode",
                  "hostname"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "host": {
                    "type": "string"
                  },
                  "mode": {
                    "type": "string",
                    "enum": [
                      "targeted"
                    ]
                  }
                },
                "required": [
                  "mode",
                  "host"
                ],
                "type": "object"
              },
              {
                "properties": {
                  "mode": {
                    "type": "string",
                    "enum": [
                      "targeted"
                    ]
                  },
                  "target": {
                    "type": "array",
                    "items": {
                      "$ref": "#/components/schemas/workers_placement_target"
                    },
                    "maxItems": 1,
                    "minItems": 1
                  }
                },
                "required": [
                  "mode",
                  "target"
                ],
                "type": "object"
              }
            ]
          },
          {
            "properties": {
              "last_analyzed_at": {
                "type": "string",
                "format": "date-time",
                "readOnly": true
              },
              "status": {
                "$ref": "#/components/schemas/workers_placement_status"
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_placement_target": {
        "type": "object",
        "oneOf": [
          {
            "additionalProperties": false,
            "properties": {
              "region": {
                "type": "string"
              }
            },
            "required": [
              "region"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "hostname": {
                "type": "string"
              }
            },
            "required": [
              "hostname"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "host": {
                "type": "string"
              }
            },
            "required": [
              "host"
            ],
            "type": "object"
          }
        ]
      },
      "workers_placement_status": {
        "type": "string",
        "enum": [
          "SUCCESS",
          "UNSUPPORTED_APPLICATION",
          "INSUFFICIENT_INVOCATIONS"
        ],
        "readOnly": true
      },
      "workers_tail_consumers": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/workers_tail_consumers_script"
        },
        "nullable": true
      },
      "workers_tail_consumers_script": {
        "type": "object",
        "properties": {
          "environment": {
            "type": "string"
          },
          "namespace": {
            "type": "string"
          },
          "service": {
            "type": "string"
          }
        },
        "required": [
          "service"
        ]
      },
      "workers_usage_model": {
        "type": "string",
        "default": "standard",
        "enum": [
          "standard",
          "bundled",
          "unbound"
        ]
      },
      "workers_script-response-upload-single": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_api-response-common"
          },
          {
            "properties": {
              "result": {
                "$ref": "#/components/schemas/workers_script-response-upload"
              }
            },
            "required": [
              "result"
            ],
            "type": "object"
          }
        ]
      },
      "workers_script-response-upload": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_script-response"
          },
          {
            "properties": {
              "entry_point": {
                "type": "string",
                "readOnly": true
              },
              "startup_time_ms": {
                "type": "integer",
                "readOnly": true
              }
            },
            "required": [
              "startup_time_ms"
            ],
            "type": "object"
          }
        ]
      },
      "workers_script-response": {
        "type": "object",
        "properties": {
          "cache_options": {
            "$ref": "#/components/schemas/workers_cache_options"
          },
          "compatibility_date": {
            "$ref": "#/components/schemas/workers_compatibility_date"
          },
          "compatibility_flags": {
            "$ref": "#/components/schemas/workers_compatibility_flags"
          },
          "created_on": {
            "$ref": "#/components/schemas/workers_created_on"
          },
          "etag": {
            "$ref": "#/components/schemas/workers_etag"
          },
          "exports": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_exports_config_map"
              }
            ],
            "readOnly": true
          },
          "handlers": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "has_assets": {
            "$ref": "#/components/schemas/workers_has_assets"
          },
          "has_modules": {
            "$ref": "#/components/schemas/workers_has_modules"
          },
          "id": {
            "type": "string",
            "readOnly": true
          },
          "last_deployed_from": {
            "type": "string"
          },
          "logpush": {
            "$ref": "#/components/schemas/workers_logpush"
          },
          "migration_tag": {
            "type": "string"
          },
          "modified_on": {
            "$ref": "#/components/schemas/workers_modified_on"
          },
          "named_handlers": {
            "type": "array",
            "items": {
              "properties": {
                "handlers": {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                },
                "name": {
                  "type": "string"
                }
              },
              "type": "object"
            }
          },
          "observability": {
            "$ref": "#/components/schemas/workers_observability-2"
          },
          "placement": {
            "$ref": "#/components/schemas/workers_placement_info"
          },
          "placement_mode": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_placement_mode"
              },
              {
                "deprecated": true,
                "type": "string"
              }
            ]
          },
          "placement_status": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_placement_status"
              },
              {
                "deprecated": true,
                "type": "string"
              }
            ]
          },
          "tag": {
            "type": "string",
            "readOnly": true
          },
          "tags": {
            "$ref": "#/components/schemas/workers_tags"
          },
          "tail_consumers": {
            "$ref": "#/components/schemas/workers_tail_consumers"
          },
          "usage_model": {
            "$ref": "#/components/schemas/workers_usage_model"
          }
        }
      },
      "workers_created_on": {
        "type": "string",
        "format": "date-time",
        "readOnly": true
      },
      "workers_etag": {
        "type": "string",
        "readOnly": true
      },
      "workers_has_assets": {
        "type": "boolean"
      },
      "workers_has_modules": {
        "type": "boolean"
      },
      "workers_modified_on": {
        "type": "string",
        "format": "date-time",
        "readOnly": true
      },
      "workers_placement_mode": {
        "type": "string",
        "enum": [
          "smart",
          "targeted"
        ]
      },
      "workers_tags": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/workers_tag"
        },
        "maxItems": 10,
        "nullable": true
      },
      "workers_tag": {
        "type": "string",
        "maxLength": 1024,
        "pattern": "^[^,&]*$"
      },
      "workers_exports_reconciliation_error_response": {
        "type": "object",
        "properties": {
          "errors": {
            "type": "array",
            "items": {
              "properties": {
                "code": {
                  "type": "integer",
                  "enum": [
                    100402
                  ]
                },
                "message": {
                  "type": "string"
                },
                "meta": {
                  "type": "object",
                  "properties": {
                    "details": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/workers_exports_reconciliation_error"
                      }
                    }
                  },
                  "required": [
                    "details"
                  ]
                }
              },
              "required": [
                "code",
                "message",
                "meta"
              ],
              "type": "object"
            }
          },
          "messages": {
            "$ref": "#/components/schemas/workers_messages"
          },
          "result": {
            "type": "object",
            "enum": [
              null
            ],
            "nullable": true
          },
          "success": {
            "type": "boolean",
            "enum": [
              false
            ]
          }
        },
        "required": [
          "success",
          "errors",
          "messages",
          "result"
        ]
      },
      "workers_exports_reconciliation_error": {
        "type": "object",
        "properties": {
          "class": {
            "type": "string"
          },
          "message": {
            "type": "string"
          },
          "namespace_id": {
            "type": "string",
            "format": "uuid"
          },
          "referencing_scripts": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "scenario": {
            "$ref": "#/components/schemas/workers_exports_reconciliation_scenario"
          },
          "suggestion": {
            "type": "string"
          }
        },
        "required": [
          "class",
          "scenario",
          "message"
        ]
      },
      "workers_create-assets-upload-session-object": {
        "type": "object",
        "properties": {
          "manifest": {
            "type": "object",
            "additionalProperties": {
              "$ref": "#/components/schemas/workers_manifest-value"
            }
          }
        },
        "required": [
          "manifest"
        ]
      },
      "workers_manifest-value": {
        "type": "object",
        "properties": {
          "hash": {
            "type": "string"
          },
          "size": {
            "type": "integer"
          }
        },
        "required": [
          "hash",
          "size"
        ]
      },
      "workers_create-assets-upload-session-response": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_api-response-common"
          },
          {
            "properties": {
              "result": {
                "type": "object",
                "properties": {
                  "buckets": {
                    "type": "array",
                    "items": {
                      "items": {
                        "type": "string"
                      },
                      "type": "array"
                    }
                  },
                  "jwt": {
                    "type": "string"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_api-response-collection": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_api-response-common"
          },
          {
            "properties": {
              "result_info": {
                "type": "object",
                "properties": {
                  "count": {
                    "type": "number"
                  },
                  "page": {
                    "type": "number"
                  },
                  "per_page": {
                    "type": "number"
                  },
                  "total_count": {
                    "type": "number"
                  },
                  "total_pages": {
                    "type": "number"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_deployment": {
        "type": "object",
        "properties": {
          "annotations": {
            "type": "object",
            "properties": {
              "workers/message": {
                "type": "string",
                "maxLength": 1000
              },
              "workers/triggered_by": {
                "type": "string",
                "readOnly": true
              }
            }
          },
          "author_email": {
            "type": "string",
            "format": "email",
            "readOnly": true
          },
          "code_update_strategy": {
            "oneOf": [
              {
                "$ref": "#/components/schemas/workers_code_update_strategy"
              },
              {
                "enum": [
                  null
                ],
                "nullable": true,
                "type": "object"
              }
            ],
            "writeOnly": true
          },
          "created_on": {
            "type": "string",
            "format": "date-time",
            "readOnly": true
          },
          "id": {
            "type": "string",
            "format": "uuid",
            "readOnly": true
          },
          "source": {
            "type": "string",
            "readOnly": true
          },
          "strategy": {
            "type": "string",
            "enum": [
              "percentage"
            ]
          },
          "versions": {
            "type": "array",
            "items": {
              "properties": {
                "percentage": {
                  "type": "number",
                  "maximum": 100,
                  "minimum": 0.01
                },
                "version_id": {
                  "type": "string",
                  "format": "uuid"
                }
              },
              "required": [
                "version_id",
                "percentage"
              ],
              "type": "object"
            }
          }
        },
        "required": [
          "id",
          "source",
          "strategy",
          "versions",
          "created_on"
        ]
      },
      "workers_secret": {
        "type": "object",
        "discriminator": {
          "mapping": {
            "secret_key": "#/components/schemas/workers_binding_kind_secret_key",
            "secret_text": "#/components/schemas/workers_binding_kind_secret_text"
          },
          "propertyName": "type"
        },
        "oneOf": [
          {
            "$ref": "#/components/schemas/workers_binding_kind_secret_text"
          },
          {
            "$ref": "#/components/schemas/workers_binding_kind_secret_key"
          }
        ]
      },
      "workers_script-and-version-settings-response": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_api-response-common"
          },
          {
            "properties": {
              "result": {
                "$ref": "#/components/schemas/workers_script-and-version-settings-item"
              }
            },
            "required": [
              "result"
            ],
            "type": "object"
          }
        ]
      },
      "workers_script-and-version-settings-item": {
        "type": "object",
        "properties": {
          "annotations": {
            "type": "object",
            "properties": {
              "workers/message": {
                "type": "string",
                "maxLength": 1000
              },
              "workers/tag": {
                "type": "string",
                "maxLength": 100
              },
              "workers/triggered_by": {
                "type": "string",
                "readOnly": true
              }
            }
          },
          "bindings": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_bindings"
              },
              {
                "default": [],
                "items": {
                  "$ref": "#/components/schemas/workers_binding_item"
                },
                "type": "array"
              }
            ]
          },
          "cache_options": {
            "$ref": "#/components/schemas/workers_cache_options"
          },
          "compatibility_date": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_compatibility_date"
              },
              {
                "default": "",
                "type": "string"
              }
            ]
          },
          "compatibility_flags": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_compatibility_flags"
              },
              {
                "default": [],
                "items": {
                  "type": "string"
                },
                "type": "array"
              }
            ]
          },
          "exports": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_exports_config_map"
              }
            ],
            "writeOnly": true
          },
          "exports_reconciliation": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_exports_reconciliation_result"
              }
            ]
          },
          "limits": {
            "$ref": "#/components/schemas/workers_limits"
          },
          "logpush": {
            "$ref": "#/components/schemas/workers_logpush"
          },
          "migrations": {
            "oneOf": [
              {
                "$ref": "#/components/schemas/workers_single_step_migrations"
              },
              {
                "$ref": "#/components/schemas/workers_multiple_step_migrations"
              }
            ],
            "writeOnly": true
          },
          "observability": {
            "$ref": "#/components/schemas/workers_observability-2"
          },
          "placement": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_placement_info_no_status"
              },
              {
                "default": {},
                "type": "object"
              }
            ]
          },
          "tags": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_tags"
              },
              {
                "default": [],
                "items": {
                  "type": "string"
                },
                "type": "array"
              }
            ]
          },
          "tail_consumers": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_tail_consumers"
              },
              {
                "default": [],
                "items": {
                  "$ref": "#/components/schemas/workers_tail_consumers_script"
                },
                "type": "array"
              }
            ]
          },
          "usage_model": {
            "$ref": "#/components/schemas/workers_usage_model"
          }
        }
      },
      "workers_placement_info_no_status": {
        "type": "object",
        "oneOf": [
          {
            "additionalProperties": false,
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "smart"
                ]
              }
            },
            "required": [
              "mode"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "region": {
                "type": "string"
              }
            },
            "required": [
              "region"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "hostname": {
                "type": "string"
              }
            },
            "required": [
              "hostname"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "host": {
                "type": "string"
              }
            },
            "required": [
              "host"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "targeted"
                ]
              },
              "region": {
                "type": "string"
              }
            },
            "required": [
              "mode",
              "region"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "hostname": {
                "type": "string"
              },
              "mode": {
                "type": "string",
                "enum": [
                  "targeted"
                ]
              }
            },
            "required": [
              "mode",
              "hostname"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "host": {
                "type": "string"
              },
              "mode": {
                "type": "string",
                "enum": [
                  "targeted"
                ]
              }
            },
            "required": [
              "mode",
              "host"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "mode": {
                "type": "string",
                "enum": [
                  "targeted"
                ]
              },
              "target": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/workers_placement_target"
                },
                "maxItems": 1,
                "minItems": 1
              }
            },
            "required": [
              "mode",
              "target"
            ],
            "type": "object"
          }
        ]
      },
      "workers_subdomain": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean",
            "default": false
          },
          "previews_enabled": {
            "type": "boolean"
          }
        },
        "required": [
          "enabled",
          "previews_enabled"
        ]
      },
      "access_response_collection-4": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/access_service-tokens"
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_service-tokens": {
        "type": "object",
        "properties": {
          "client_id": {
            "$ref": "#/components/schemas/access_client_id"
          },
          "created_at": {
            "$ref": "#/components/schemas/access_created_at"
          },
          "duration": {
            "$ref": "#/components/schemas/access_duration"
          },
          "enabled": {
            "$ref": "#/components/schemas/access_enabled"
          },
          "expires_at": {
            "$ref": "#/components/schemas/access_timestamp"
          },
          "id": {
            "allOf": [
              {
                "type": "string"
              },
              {
                "$ref": "#/components/schemas/access_uuid"
              }
            ]
          },
          "last_seen_at": {
            "allOf": [
              {
                "type": "string"
              },
              {
                "$ref": "#/components/schemas/access_timestamp"
              }
            ]
          },
          "leak_report_url": {
            "$ref": "#/components/schemas/access_leak_report_url"
          },
          "leak_reported_at": {
            "$ref": "#/components/schemas/access_leak_reported_at"
          },
          "leak_reporter": {
            "$ref": "#/components/schemas/access_leak_reporter"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-2"
          },
          "tags": {
            "$ref": "#/components/schemas/access_tags"
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_updated_at"
          }
        }
      },
      "access_client_id": {
        "type": "string"
      },
      "access_duration": {
        "type": "string",
        "default": "8760h"
      },
      "access_enabled": {
        "type": "boolean"
      },
      "access_leak_report_url": {
        "type": "string",
        "format": "uri",
        "readOnly": true
      },
      "access_leak_reported_at": {
        "type": "string",
        "format": "date-time",
        "readOnly": true
      },
      "access_leak_reporter": {
        "type": "string",
        "readOnly": true
      },
      "access_name-2": {
        "type": "string"
      },
      "access_tags": {
        "type": "object",
        "additionalProperties": {
          "maxLength": 256,
          "type": "string"
        },
        "maxProperties": 5,
        "nullable": true
      },
      "access_client_secret_version": {
        "type": "number",
        "default": 1
      },
      "access_previous_client_secret_expires_at": {
        "type": "string",
        "format": "date-time"
      },
      "access_create_response": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-single"
          },
          {
            "properties": {
              "result": {
                "type": "object",
                "properties": {
                  "client_id": {
                    "$ref": "#/components/schemas/access_client_id"
                  },
                  "client_secret": {
                    "$ref": "#/components/schemas/access_client_secret"
                  },
                  "created_at": {
                    "$ref": "#/components/schemas/access_created_at"
                  },
                  "duration": {
                    "$ref": "#/components/schemas/access_duration"
                  },
                  "enabled": {
                    "$ref": "#/components/schemas/access_enabled"
                  },
                  "id": {
                    "type": "string"
                  },
                  "name": {
                    "$ref": "#/components/schemas/access_name-2"
                  },
                  "tags": {
                    "$ref": "#/components/schemas/access_tags"
                  },
                  "updated_at": {
                    "$ref": "#/components/schemas/access_updated_at"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_client_secret": {
        "type": "string"
      },
      "access_response_collection-2": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "$ref": "#/components/schemas/access_groups-2"
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_groups-2": {
        "type": "object",
        "properties": {
          "created_at": {
            "$ref": "#/components/schemas/access_created_at"
          },
          "exclude": {
            "$ref": "#/components/schemas/access_exclude"
          },
          "id": {
            "$ref": "#/components/schemas/access_uuid"
          },
          "include": {
            "$ref": "#/components/schemas/access_include"
          },
          "is_default": {
            "$ref": "#/components/schemas/access_require"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-6"
          },
          "require": {
            "$ref": "#/components/schemas/access_require"
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_updated_at"
          }
        }
      },
      "access_exclude": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rule"
        }
      },
      "access_include": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rule"
        }
      },
      "access_require": {
        "type": "array",
        "items": {
          "$ref": "#/components/schemas/access_rule"
        }
      },
      "access_name-6": {
        "type": "string"
      },
      "access_response_collection": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-collection"
          },
          {
            "properties": {
              "result": {
                "type": "array",
                "items": {
                  "anyOf": [
                    {
                      "$ref": "#/components/schemas/access_azureAD"
                    },
                    {
                      "$ref": "#/components/schemas/access_centrify"
                    },
                    {
                      "$ref": "#/components/schemas/access_facebook"
                    },
                    {
                      "$ref": "#/components/schemas/access_github"
                    },
                    {
                      "$ref": "#/components/schemas/access_google"
                    },
                    {
                      "$ref": "#/components/schemas/access_google-apps"
                    },
                    {
                      "$ref": "#/components/schemas/access_linkedin"
                    },
                    {
                      "$ref": "#/components/schemas/access_oidc"
                    },
                    {
                      "$ref": "#/components/schemas/access_duo"
                    },
                    {
                      "$ref": "#/components/schemas/access_okta"
                    },
                    {
                      "$ref": "#/components/schemas/access_onelogin"
                    },
                    {
                      "$ref": "#/components/schemas/access_pingone"
                    },
                    {
                      "$ref": "#/components/schemas/access_saml"
                    },
                    {
                      "$ref": "#/components/schemas/access_yandex"
                    },
                    {
                      "$ref": "#/components/schemas/access_onetimepin"
                    },
                    {
                      "$ref": "#/components/schemas/access_cloudflare"
                    },
                    {
                      "$ref": "#/components/schemas/access_passkeys"
                    }
                  ]
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_azureAD": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "type": "object",
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_oidc-scopes-support"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "conditional_access_enabled": {
                        "type": "boolean"
                      },
                      "directory_id": {
                        "type": "string"
                      },
                      "prompt": {
                        "type": "string",
                        "enum": [
                          "login",
                          "select_account",
                          "none"
                        ]
                      },
                      "support_groups": {
                        "type": "boolean"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_identity-provider": {
        "type": "object",
        "properties": {
          "config": {
            "type": "object"
          },
          "id": {
            "$ref": "#/components/schemas/access_uuid"
          },
          "name": {
            "$ref": "#/components/schemas/access_name-3"
          },
          "read_only": {
            "type": "boolean",
            "readOnly": true
          },
          "saml_certificate_set": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_saml_certificate_set"
              }
            ],
            "readOnly": true
          },
          "saml_certificate_set_id": {
            "type": "string",
            "format": "uuid"
          },
          "scim_config": {
            "type": "object",
            "properties": {
              "enabled": {
                "type": "boolean",
                "default": false
              },
              "identity_update_behavior": {
                "type": "string",
                "default": "no_action",
                "enum": [
                  "automatic",
                  "reauth",
                  "no_action"
                ]
              },
              "scim_base_url": {
                "type": "string",
                "readOnly": true
              },
              "seat_deprovision": {
                "type": "boolean",
                "default": false
              },
              "secret": {
                "type": "string",
                "readOnly": true
              },
              "user_deprovision": {
                "type": "boolean",
                "default": false
              }
            }
          },
          "type": {
            "type": "string",
            "enum": [
              "onetimepin",
              "azureAD",
              "saml",
              "centrify",
              "facebook",
              "github",
              "google-apps",
              "google",
              "linkedin",
              "oidc",
              "duo",
              "okta",
              "onelogin",
              "pingone",
              "yandex",
              "cloudflare",
              "passkeys"
            ]
          }
        },
        "required": [
          "name",
          "type",
          "config"
        ]
      },
      "access_name-3": {
        "type": "string"
      },
      "access_saml_certificate_set": {
        "type": "object",
        "properties": {
          "created_at": {
            "type": "string",
            "format": "date-time"
          },
          "current_certificate": {
            "allOf": [
              {
                "$ref": "#/components/schemas/access_saml_certificate"
              }
            ]
          },
          "previous_certificate": {
            "type": "object",
            "nullable": true
          },
          "uid": {
            "type": "string",
            "format": "uuid"
          },
          "updated_at": {
            "type": "string",
            "format": "date-time"
          }
        },
        "required": [
          "uid",
          "created_at",
          "updated_at"
        ]
      },
      "access_saml_certificate": {
        "type": "object",
        "properties": {
          "is_current": {
            "type": "boolean"
          },
          "not_after": {
            "type": "string",
            "format": "date-time"
          },
          "public_certificate": {
            "type": "string"
          },
          "uid": {
            "type": "string",
            "format": "uuid"
          }
        },
        "required": [
          "uid",
          "public_certificate",
          "not_after",
          "is_current"
        ]
      },
      "access_generic-oauth-config": {
        "type": "object",
        "properties": {
          "client_id": {
            "type": "string"
          },
          "client_secret": {
            "type": "string"
          }
        }
      },
      "access_oidc-scopes-support": {
        "type": "object",
        "properties": {
          "scopes": {
            "type": "array",
            "items": {
              "type": "string"
            }
          }
        }
      },
      "access_custom-claims-support": {
        "type": "object",
        "properties": {
          "claims": {
            "type": "array",
            "items": {
              "type": "string"
            }
          },
          "email_claim_name": {
            "type": "string"
          }
        }
      },
      "access_centrify": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_oidc-scopes-support"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "centrify_account": {
                        "type": "string"
                      },
                      "centrify_app_id": {
                        "type": "string"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_facebook": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "$ref": "#/components/schemas/access_generic-oauth-config"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_github": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "$ref": "#/components/schemas/access_generic-oauth-config"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_google": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_google-apps": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "apps_domain": {
                        "type": "string"
                      },
                      "prompt": {
                        "type": "string",
                        "enum": [
                          "none",
                          "consent",
                          "select_account"
                        ]
                      },
                      "use_login_hint": {
                        "type": "boolean"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_linkedin": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "$ref": "#/components/schemas/access_generic-oauth-config"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_oidc": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "auth_url": {
                        "type": "string"
                      },
                      "certs_url": {
                        "type": "string"
                      },
                      "pkce_enabled": {
                        "type": "boolean"
                      },
                      "public_client": {
                        "type": "boolean",
                        "default": false
                      },
                      "scopes": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        }
                      },
                      "token_url": {
                        "type": "string"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_duo": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "type": "object",
                "properties": {
                  "client_id": {
                    "type": "string"
                  },
                  "client_secret": {
                    "type": "string"
                  },
                  "issuer_url": {
                    "type": "string",
                    "format": "uri"
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "duo"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_okta": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_oidc-scopes-support"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "authorization_server_id": {
                        "type": "string"
                      },
                      "okta_account": {
                        "type": "string"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_onelogin": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_oidc-scopes-support"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "onelogin_account": {
                        "type": "string"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_pingone": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_generic-oauth-config"
                  },
                  {
                    "$ref": "#/components/schemas/access_oidc-scopes-support"
                  },
                  {
                    "$ref": "#/components/schemas/access_custom-claims-support"
                  },
                  {
                    "properties": {
                      "ping_env_id": {
                        "type": "string"
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_saml": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "type": "object",
                "properties": {
                  "attributes": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  "email_attribute_name": {
                    "type": "string"
                  },
                  "enable_encryption": {
                    "type": "boolean",
                    "default": false
                  },
                  "force_authn": {
                    "type": "boolean",
                    "default": false
                  },
                  "header_attributes": {
                    "type": "array",
                    "items": {
                      "properties": {
                        "attribute_name": {
                          "type": "string"
                        },
                        "header_name": {
                          "type": "string"
                        }
                      },
                      "type": "object"
                    }
                  },
                  "idp_public_certs": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    }
                  },
                  "issuer_url": {
                    "type": "string"
                  },
                  "max_sso_url_length": {
                    "type": "integer",
                    "maximum": 100000,
                    "minimum": 512
                  },
                  "metadata_url": {
                    "type": "string",
                    "format": "uri"
                  },
                  "sign_request": {
                    "type": "boolean",
                    "default": false
                  },
                  "sso_target_url": {
                    "type": "string"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "access_yandex": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "$ref": "#/components/schemas/access_generic-oauth-config"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_onetimepin": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "type": "object",
                "properties": {
                  "redirect_url": {
                    "type": "string",
                    "readOnly": true
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "onetimepin"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_cloudflare": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "type": "object",
                "properties": {
                  "redirect_url": {
                    "type": "string",
                    "readOnly": true
                  },
                  "restrict_to_account_members": {
                    "type": "boolean",
                    "default": false
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "cloudflare"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_passkeys": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_identity-provider"
          },
          {
            "properties": {
              "config": {
                "type": "object",
                "properties": {
                  "login_page_auto_prompt": {
                    "type": "boolean",
                    "default": false
                  },
                  "redirect_url": {
                    "type": "string",
                    "readOnly": true
                  }
                }
              },
              "type": {
                "type": "string",
                "enum": [
                  "passkeys"
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_identity-providers": {
        "type": "object",
        "anyOf": [
          {
            "$ref": "#/components/schemas/access_azureAD"
          },
          {
            "$ref": "#/components/schemas/access_centrify"
          },
          {
            "$ref": "#/components/schemas/access_facebook"
          },
          {
            "$ref": "#/components/schemas/access_github"
          },
          {
            "$ref": "#/components/schemas/access_google"
          },
          {
            "$ref": "#/components/schemas/access_google-apps"
          },
          {
            "$ref": "#/components/schemas/access_linkedin"
          },
          {
            "$ref": "#/components/schemas/access_oidc"
          },
          {
            "$ref": "#/components/schemas/access_duo"
          },
          {
            "$ref": "#/components/schemas/access_okta"
          },
          {
            "$ref": "#/components/schemas/access_onelogin"
          },
          {
            "$ref": "#/components/schemas/access_pingone"
          },
          {
            "$ref": "#/components/schemas/access_saml"
          },
          {
            "$ref": "#/components/schemas/access_yandex"
          },
          {
            "$ref": "#/components/schemas/access_onetimepin"
          },
          {
            "$ref": "#/components/schemas/access_cloudflare"
          },
          {
            "$ref": "#/components/schemas/access_passkeys"
          }
        ]
      },
      "access_single_response-3": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-single"
          },
          {
            "properties": {
              "result": {
                "$ref": "#/components/schemas/access_identity-providers"
              }
            },
            "type": "object"
          }
        ]
      },
      "access_get_response": {
        "type": "object",
        "allOf": [
          {
            "$ref": "#/components/schemas/access_api-response-single"
          },
          {
            "properties": {
              "result": {
                "allOf": [
                  {
                    "$ref": "#/components/schemas/access_organizations"
                  },
                  {
                    "properties": {
                      "trusted_accounts": {
                        "type": "array",
                        "items": {
                          "type": "string"
                        },
                        "readOnly": true
                      }
                    },
                    "type": "object"
                  }
                ]
              }
            },
            "type": "object"
          }
        ]
      },
      "access_organizations": {
        "type": "object",
        "properties": {
          "allow_authenticate_via_warp": {
            "$ref": "#/components/schemas/access_allow_authenticate_via_warp"
          },
          "auth_domain": {
            "$ref": "#/components/schemas/access_auth_domain"
          },
          "auto_redirect_to_identity": {
            "$ref": "#/components/schemas/access_auto_redirect_to_identity"
          },
          "created_at": {
            "$ref": "#/components/schemas/access_created_at"
          },
          "custom_pages": {
            "$ref": "#/components/schemas/access_custom_pages"
          },
          "deny_unmatched_requests": {
            "$ref": "#/components/schemas/access_deny_unmatched_requests"
          },
          "deny_unmatched_requests_exempted_zone_names": {
            "$ref": "#/components/schemas/access_deny_unmatched_requests_exempted_zone_names"
          },
          "disable_end_user_app_creation": {
            "$ref": "#/components/schemas/access_disable_end_user_app_creation"
          },
          "is_ui_read_only": {
            "$ref": "#/components/schemas/access_is_ui_read_only"
          },
          "login_design": {
            "$ref": "#/components/schemas/access_login_design"
          },
          "mfa_config": {
            "$ref": "#/components/schemas/access_org_mfa_config"
          },
          "mfa_piv_key_requirements": {
            "$ref": "#/components/schemas/access_mfa_piv_key_requirements"
          },
          "mfa_required_for_all_apps": {
            "$ref": "#/components/schemas/access_mfa_required_for_all_apps"
          },
          "name": {
            "$ref": "#/components/schemas/access_name"
          },
          "service_token_inactivity": {
            "$ref": "#/components/schemas/access_service_token_inactivity"
          },
          "session_duration": {
            "$ref": "#/components/schemas/access_session_duration"
          },
          "strict_service_token_auth": {
            "$ref": "#/components/schemas/access_strict_service_token_auth"
          },
          "ui_read_only_toggle_reason": {
            "$ref": "#/components/schemas/access_ui_read_only_toggle_reason"
          },
          "updated_at": {
            "$ref": "#/components/schemas/access_updated_at"
          },
          "user_seat_expiration_inactive_time": {
            "$ref": "#/components/schemas/access_user_seat_expiration_inactive_time"
          },
          "warp_auth_non_browser_401": {
            "$ref": "#/components/schemas/access_warp_auth_non_browser_401"
          },
          "warp_auth_session_duration": {
            "$ref": "#/components/schemas/access_warp_auth_session_duration"
          }
        }
      },
      "access_allow_authenticate_via_warp": {
        "type": "boolean",
        "default": false
      },
      "access_auth_domain": {
        "type": "string"
      },
      "access_auto_redirect_to_identity": {
        "type": "boolean",
        "default": false
      },
      "access_custom_pages": {
        "type": "object",
        "properties": {
          "forbidden": {
            "type": "string"
          },
          "identity_denied": {
            "type": "string"
          }
        }
      },
      "access_deny_unmatched_requests": {
        "type": "boolean"
      },
      "access_deny_unmatched_requests_exempted_zone_names": {
        "type": "array",
        "items": {
          "type": "string"
        }
      },
      "access_disable_end_user_app_creation": {
        "type": "boolean",
        "default": false
      },
      "access_is_ui_read_only": {
        "type": "boolean",
        "default": false
      },
      "access_login_design": {
        "type": "object",
        "properties": {
          "background_color": {
            "type": "string"
          },
          "footer_text": {
            "type": "string"
          },
          "header_text": {
            "type": "string"
          },
          "logo_path": {
            "type": "string"
          },
          "text_color": {
            "type": "string"
          }
        }
      },
      "access_org_mfa_config": {
        "type": "object",
        "properties": {
          "allowed_authenticators": {
            "type": "array",
            "items": {
              "enum": [
                "totp",
                "biometrics",
                "security_key",
                "piv_key",
                "ssh_fido2_key"
              ],
              "type": "string"
            }
          },
          "amr_matching_session_duration": {
            "type": "string"
          },
          "required_aaguids": {
            "type": "string",
            "format": "uuid"
          },
          "session_duration": {
            "type": "string"
          }
        }
      },
      "access_mfa_piv_key_requirements": {
        "type": "object",
        "properties": {
          "pin_policy": {
            "type": "string",
            "enum": [
              "never",
              "once",
              "always"
            ]
          },
          "require_fips_device": {
            "type": "boolean"
          },
          "ssh_key_size": {
            "type": "array",
            "items": {
              "enum": [
                256,
                384,
                521,
                2048,
                3072,
                4096
              ],
              "type": "integer"
            }
          },
          "ssh_key_type": {
            "type": "array",
            "items": {
              "enum": [
                "ecdsa",
                "ed25519",
                "rsa"
              ],
              "type": "string"
            }
          },
          "touch_policy": {
            "type": "string",
            "enum": [
              "never",
              "always",
              "cached"
            ]
          }
        }
      },
      "access_mfa_required_for_all_apps": {
        "type": "boolean",
        "default": false
      },
      "access_name": {
        "type": "string"
      },
      "access_service_token_inactivity": {
        "type": "object",
        "properties": {
          "action": {
            "type": "string",
            "enum": [
              "disable",
              "delete"
            ]
          },
          "enabled": {
            "type": "boolean"
          },
          "inactivity_threshold_days": {
            "type": "integer",
            "maximum": 365,
            "minimum": 30
          }
        },
        "required": [
          "enabled",
          "inactivity_threshold_days",
          "action"
        ]
      },
      "access_session_duration": {
        "type": "string"
      },
      "access_strict_service_token_auth": {
        "type": "boolean"
      },
      "access_ui_read_only_toggle_reason": {
        "type": "string"
      },
      "access_user_seat_expiration_inactive_time": {
        "type": "string"
      },
      "access_warp_auth_non_browser_401": {
        "type": "boolean",
        "default": false
      },
      "access_warp_auth_session_duration": {
        "type": "string"
      },
      "workers_completed-upload-assets-response": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_api-response-common"
          },
          {
            "properties": {
              "result": {
                "type": "object",
                "properties": {
                  "jwt": {
                    "type": "string"
                  }
                }
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_upload-assets-response": {
        "allOf": [
          {
            "$ref": "#/components/schemas/workers_api-response-common"
          },
          {
            "properties": {
              "result": {
                "type": "object",
                "additionalProperties": false,
                "maxProperties": 0
              }
            },
            "type": "object"
          }
        ]
      },
      "workers_Domain": {
        "type": "object",
        "properties": {
          "cert_id": {
            "type": "string",
            "format": "uuid",
            "readOnly": true
          },
          "enabled": {
            "type": "boolean",
            "default": true
          },
          "environment": {
            "type": "string",
            "deprecated": true,
            "readOnly": true
          },
          "hostname": {
            "type": "string"
          },
          "id": {
            "type": "string",
            "readOnly": true
          },
          "previews_enabled": {
            "type": "boolean",
            "default": false
          },
          "service": {
            "type": "string"
          },
          "zone_id": {
            "type": "string"
          },
          "zone_name": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "cert_id",
          "environment",
          "zone_id",
          "zone_name",
          "hostname",
          "service",
          "previews_enabled",
          "enabled"
        ]
      },
      "workers_subdomain-2": {
        "type": "object",
        "properties": {
          "subdomain": {
            "type": "string"
          }
        },
        "required": [
          "subdomain"
        ]
      },
      "workers_Worker": {
        "type": "object",
        "properties": {
          "created_on": {
            "type": "string",
            "format": "date-time",
            "readOnly": true
          },
          "deployed_on": {
            "type": "string",
            "format": "date-time",
            "nullable": true,
            "readOnly": true
          },
          "id": {
            "type": "string",
            "readOnly": true
          },
          "logpush": {
            "type": "boolean",
            "default": false
          },
          "name": {
            "type": "string",
            "pattern": "^[a-z0-9_][a-z0-9-_]*$"
          },
          "observability": {
            "type": "object",
            "properties": {
              "enabled": {
                "type": "boolean",
                "default": false
              },
              "head_sampling_rate": {
                "type": "number",
                "default": 1
              },
              "issues": {
                "type": "object",
                "nullable": true,
                "properties": {
                  "enabled": {
                    "type": "boolean",
                    "default": false
                  }
                }
              },
              "logs": {
                "type": "object",
                "properties": {
                  "destinations": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "default": []
                  },
                  "enabled": {
                    "type": "boolean",
                    "default": false
                  },
                  "head_sampling_rate": {
                    "type": "number",
                    "default": 1
                  },
                  "invocation_logs": {
                    "type": "boolean",
                    "default": true
                  },
                  "persist": {
                    "type": "boolean",
                    "default": true
                  }
                }
              },
              "redact_query_string": {
                "type": "boolean",
                "default": false
              },
              "traces": {
                "type": "object",
                "properties": {
                  "destinations": {
                    "type": "array",
                    "items": {
                      "type": "string"
                    },
                    "default": []
                  },
                  "enabled": {
                    "type": "boolean",
                    "default": false
                  },
                  "head_sampling_rate": {
                    "type": "number",
                    "default": 1
                  },
                  "persist": {
                    "type": "boolean",
                    "default": true
                  },
                  "propagation_policy": {
                    "type": "string",
                    "enum": [
                      "authenticated",
                      "accept",
                      null
                    ],
                    "nullable": true
                  }
                }
              }
            }
          },
          "previews_base_config": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_PreviewsBaseConfig"
              }
            ]
          },
          "references": {
            "type": "object",
            "properties": {
              "dispatch_namespace_outbounds": {
                "type": "array",
                "items": {
                  "properties": {
                    "namespace_id": {
                      "type": "string"
                    },
                    "namespace_name": {
                      "type": "string"
                    },
                    "worker_id": {
                      "type": "string"
                    },
                    "worker_name": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "worker_id",
                    "worker_name",
                    "namespace_id",
                    "namespace_name"
                  ],
                  "type": "object"
                }
              },
              "domains": {
                "type": "array",
                "items": {
                  "properties": {
                    "certificate_id": {
                      "type": "string"
                    },
                    "hostname": {
                      "type": "string"
                    },
                    "id": {
                      "type": "string"
                    },
                    "zone_id": {
                      "type": "string"
                    },
                    "zone_name": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "id",
                    "hostname",
                    "zone_id",
                    "zone_name",
                    "certificate_id"
                  ],
                  "type": "object"
                }
              },
              "durable_objects": {
                "type": "array",
                "items": {
                  "properties": {
                    "namespace_id": {
                      "type": "string"
                    },
                    "namespace_name": {
                      "type": "string"
                    },
                    "worker_id": {
                      "type": "string"
                    },
                    "worker_name": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "worker_id",
                    "worker_name",
                    "namespace_id",
                    "namespace_name"
                  ],
                  "type": "object"
                }
              },
              "queues": {
                "type": "array",
                "items": {
                  "properties": {
                    "queue_consumer_id": {
                      "type": "string"
                    },
                    "queue_id": {
                      "type": "string"
                    },
                    "queue_name": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "queue_id",
                    "queue_name",
                    "queue_consumer_id"
                  ],
                  "type": "object"
                }
              },
              "workers": {
                "type": "array",
                "items": {
                  "properties": {
                    "id": {
                      "type": "string"
                    },
                    "name": {
                      "type": "string"
                    }
                  },
                  "required": [
                    "id",
                    "name"
                  ],
                  "type": "object"
                }
              }
            },
            "readOnly": true,
            "required": [
              "workers",
              "domains",
              "dispatch_namespace_outbounds",
              "durable_objects",
              "queues"
            ]
          },
          "subdomain": {
            "type": "object",
            "properties": {
              "enabled": {
                "type": "boolean",
                "default": false
              },
              "preview_url_suffix": {
                "type": "string",
                "readOnly": true
              },
              "previews_enabled": {
                "type": "boolean"
              },
              "url": {
                "type": "string",
                "format": "uri",
                "readOnly": true
              }
            }
          },
          "tags": {
            "type": "array",
            "items": {
              "maxLength": 1024,
              "pattern": "^[^,&]*$",
              "type": "string"
            },
            "default": [],
            "maxItems": 8
          },
          "tail_consumers": {
            "type": "array",
            "items": {
              "properties": {
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "name"
              ],
              "type": "object"
            },
            "default": []
          },
          "updated_on": {
            "type": "string",
            "format": "date-time",
            "readOnly": true
          }
        },
        "required": [
          "id",
          "name",
          "tags",
          "subdomain",
          "observability",
          "logpush",
          "tail_consumers",
          "created_on",
          "updated_on",
          "references"
        ]
      },
      "workers_PreviewsBaseConfig": {
        "type": "object",
        "properties": {
          "cache_options": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_cache_options"
              }
            ]
          },
          "env": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_env"
              }
            ]
          },
          "limits": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_limits"
              }
            ]
          },
          "logpush": {
            "type": "boolean"
          },
          "observability": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_observability"
              }
            ]
          },
          "placement": {
            "allOf": [
              {
                "$ref": "#/components/schemas/workers_placement_info_no_status"
              }
            ]
          },
          "tail_consumers": {
            "type": "array",
            "items": {
              "properties": {
                "name": {
                  "type": "string"
                }
              },
              "required": [
                "name"
              ],
              "type": "object"
            }
          }
        }
      },
      "workers_env": {
        "type": "object",
        "additionalProperties": {
          "$ref": "#/components/schemas/workers_env_binding_item"
        }
      },
      "workers_env_binding_item": {
        "type": "object",
        "properties": {
          "type": {
            "type": "string"
          }
        },
        "additionalProperties": true,
        "required": [
          "type"
        ]
      },
      "workers_observability": {
        "type": "object",
        "properties": {
          "enabled": {
            "type": "boolean",
            "default": false
          },
          "head_sampling_rate": {
            "type": "number",
            "default": 1
          },
          "issues": {
            "type": "object",
            "nullable": true,
            "properties": {
              "enabled": {
                "type": "boolean",
                "default": false
              }
            }
          },
          "logs": {
            "type": "object",
            "properties": {
              "destinations": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "default": []
              },
              "enabled": {
                "type": "boolean",
                "default": false
              },
              "head_sampling_rate": {
                "type": "number",
                "default": 1
              },
              "invocation_logs": {
                "type": "boolean",
                "default": true
              },
              "persist": {
                "type": "boolean",
                "default": true
              }
            }
          },
          "redact_query_string": {
            "type": "boolean",
            "default": false
          },
          "traces": {
            "type": "object",
            "properties": {
              "destinations": {
                "type": "array",
                "items": {
                  "type": "string"
                },
                "default": []
              },
              "enabled": {
                "type": "boolean",
                "default": false
              },
              "head_sampling_rate": {
                "type": "number",
                "default": 1
              },
              "persist": {
                "type": "boolean",
                "default": true
              },
              "propagation_policy": {
                "type": "string",
                "enum": [
                  "authenticated",
                  "accept",
                  null
                ],
                "nullable": true
              }
            }
          }
        }
      },
      "workers_ErrorMissingParam": {
        "type": "object",
        "properties": {
          "code": {
            "type": "integer",
            "enum": [
              10003
            ]
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "code",
          "message"
        ]
      },
      "workers_ErrorWorkerNotFound": {
        "type": "object",
        "properties": {
          "code": {
            "type": "integer",
            "enum": [
              10007
            ]
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "code",
          "message"
        ]
      },
      "workers_ErrorInternalServer": {
        "type": "object",
        "properties": {
          "code": {
            "type": "integer",
            "enum": [
              10002
            ]
          },
          "message": {
            "type": "string"
          }
        },
        "required": [
          "code",
          "message"
        ]
      }
    },
    "parameters": {
      "dns-records_name": {
        "in": "query",
        "name": "name",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_name_exact": {
        "in": "query",
        "name": "name.exact",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_name_contains": {
        "in": "query",
        "name": "name.contains",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_name_startswith": {
        "in": "query",
        "name": "name.startswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_name_endswith": {
        "in": "query",
        "name": "name.endswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_type": {
        "in": "query",
        "name": "type",
        "schema": {
          "$ref": "#/components/schemas/dns-records_type"
        }
      },
      "dns-records_content": {
        "in": "query",
        "name": "content",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_content_exact": {
        "in": "query",
        "name": "content.exact",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_content_contains": {
        "in": "query",
        "name": "content.contains",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_content_startswith": {
        "in": "query",
        "name": "content.startswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_content_endswith": {
        "in": "query",
        "name": "content.endswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_proxied": {
        "in": "query",
        "name": "proxied",
        "schema": {
          "$ref": "#/components/schemas/dns-records_proxied"
        }
      },
      "dns-records_match": {
        "in": "query",
        "name": "match",
        "schema": {
          "$ref": "#/components/schemas/dns-records_match"
        }
      },
      "dns-records_comment": {
        "in": "query",
        "name": "comment",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_comment_present": {
        "in": "query",
        "name": "comment.present",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_comment_absent": {
        "in": "query",
        "name": "comment.absent",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_comment_exact": {
        "in": "query",
        "name": "comment.exact",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_comment_contains": {
        "in": "query",
        "name": "comment.contains",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_comment_startswith": {
        "in": "query",
        "name": "comment.startswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_comment_endswith": {
        "in": "query",
        "name": "comment.endswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag": {
        "in": "query",
        "name": "tag",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag_present": {
        "in": "query",
        "name": "tag.present",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag_absent": {
        "in": "query",
        "name": "tag.absent",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag_exact": {
        "in": "query",
        "name": "tag.exact",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag_contains": {
        "in": "query",
        "name": "tag.contains",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag_startswith": {
        "in": "query",
        "name": "tag.startswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_tag_endswith": {
        "in": "query",
        "name": "tag.endswith",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_search": {
        "in": "query",
        "name": "search",
        "schema": {
          "$ref": "#/components/schemas/dns-records_search"
        }
      },
      "dns-records_tag_match": {
        "in": "query",
        "name": "tag_match",
        "schema": {
          "$ref": "#/components/schemas/dns-records_tag_match"
        }
      },
      "dns-records_cursor": {
        "allowEmptyValue": true,
        "in": "query",
        "name": "cursor",
        "schema": {
          "type": "string",
          "maxLength": 6144
        }
      },
      "dns-records_prev_cursor": {
        "in": "query",
        "name": "prev_cursor",
        "schema": {
          "type": "string",
          "maxLength": 6144,
          "minLength": 1
        }
      },
      "dns-records_include_shadow_metadata": {
        "in": "query",
        "name": "include_shadow_metadata",
        "schema": {
          "type": "boolean",
          "default": false
        }
      },
      "dns-records_shadowed_by_name": {
        "in": "query",
        "name": "shadowed_by_name",
        "schema": {
          "type": "string"
        }
      },
      "dns-records_shadowing_name": {
        "in": "query",
        "name": "shadowing_name",
        "schema": {
          "type": "string"
        }
      },
      "access_page": {
        "in": "query",
        "name": "page",
        "schema": {
          "type": "integer",
          "default": 1
        }
      },
      "access_per_page": {
        "in": "query",
        "name": "per_page",
        "schema": {
          "type": "integer",
          "default": 1000,
          "maximum": 1000,
          "minimum": 1
        }
      },
      "r2_cf-r2-jurisdiction": {
        "in": "header",
        "name": "cf-r2-jurisdiction",
        "schema": {
          "type": "string",
          "default": "default",
          "enum": [
            "default",
            "eu",
            "us",
            "fedramp",
            "fedramp-high"
          ]
        }
      },
      "access_per_page-2": {
        "in": "query",
        "name": "per_page",
        "schema": {
          "type": "integer",
          "default": 100,
          "maximum": 1000,
          "minimum": 1
        }
      }
    },
    "requestBodies": {
      "workers_script_upload": {
        "content": {
          "application/javascript": {
            "schema": {
              "type": "string"
            }
          },
          "multipart/form-data": {
            "encoding": {
              "files": {
                "contentType": "application/javascript+module, text/javascript+module, application/javascript, text/javascript, text/x-python, text/x-python-requirement, application/wasm, text/plain, application/octet-stream, application/source-map"
              },
              "metadata": {
                "contentType": "application/json"
              }
            },
            "schema": {
              "type": "object",
              "properties": {
                "files": {
                  "type": "array",
                  "items": {
                    "format": "binary",
                    "type": "string"
                  }
                },
                "metadata": {
                  "allOf": [
                    {
                      "$ref": "#/components/schemas/workers_multipart-script-metadata"
                    },
                    {
                      "properties": {
                        "annotations": {
                          "type": "object",
                          "properties": {
                            "workers/message": {
                              "type": "string",
                              "maxLength": 1000
                            },
                            "workers/tag": {
                              "type": "string",
                              "maxLength": 100
                            }
                          }
                        }
                      },
                      "type": "object"
                    }
                  ]
                }
              },
              "required": [
                "metadata"
              ]
            }
          },
          "text/javascript": {
            "schema": {
              "type": "string"
            }
          }
        },
        "required": true
      }
    },
    "responses": {
      "workers_ErrorWorkerNotFound": {
        "content": {
          "application/json": {
            "schema": {
              "allOf": [
                {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                },
                {
                  "properties": {
                    "errors": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/workers_ErrorWorkerNotFound"
                      }
                    }
                  },
                  "required": [
                    "errors"
                  ],
                  "type": "object"
                }
              ]
            }
          }
        }
      },
      "workers_ErrorInternalServer": {
        "content": {
          "application/json": {
            "schema": {
              "allOf": [
                {
                  "$ref": "#/components/schemas/workers_api-response-common-failure"
                },
                {
                  "properties": {
                    "errors": {
                      "type": "array",
                      "items": {
                        "$ref": "#/components/schemas/workers_ErrorInternalServer"
                      }
                    }
                  },
                  "required": [
                    "errors"
                  ],
                  "type": "object"
                }
              ]
            }
          }
        }
      }
    }
  }
};
