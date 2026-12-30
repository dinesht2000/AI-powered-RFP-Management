# RFP Generation API Usage

## Overview

The RFP (Request for Proposal) generation API allows you to convert natural language procurement needs into structured RFP documents using AI.

## Setup

Follow [deployment, access and delivery instructions](../docs/architecture.md). Configure MongoDB, an individual buyer or admin access token, and the exact frontend origin. Use `AI_PROVIDER` and its corresponding API key for generation. SMTP invitations require `SMTP_HOST`, `SMTP_PORT`, `EMAIL_FROM` and any required SMTP credentials. Polling requires IMAP credentials.

All API calls require HTTP Basic authentication. Set `RFP_USERNAME` to your username and supply the private access token at the curl password prompt. Use TLS outside local development.

## API Endpoints

### Generate RFP from Natural Language

**POST** `/api/rfps/create`

Converts natural language procurement requests into structured RFP documents.

**Request Body:**
```json
{
  "naturalLanguageInput": "I need to procure laptops and monitors for our new office. We need 50 laptops with at least 16GB RAM, SSD storage, and 50 27-inch monitors. Budget is around $75,000. We need delivery within 30 days. Payment terms are net 30."
}
```

**Response:**
```json
{
  "message": "RFP generated successfully",
  "data": {
    "rfp": {
      "id": "uuid",
      "title": "Procurement of Laptops and Monitors for New Office",
      "description": "Detailed description with budget, requirements, and terms...",
      "rfp_number": "RFP-XXXXX-XXXX",
      "status": "draft",
      "due_date": "2024-02-15T00:00:00.000Z",
      "created_by": "user@example.com",
      "created_at": "2024-01-15T10:00:00.000Z",
      "updated_at": "2024-01-15T10:00:00.000Z"
    },
    "extractedData": {
      "budget": "$75,000",
      "requirements": [
        "50 laptops with at least 16GB RAM",
        "SSD storage",
        "50 27-inch monitors"
      ],
      "terms": "Payment terms are net 30"
    }
  }
}
```

### Example Request

```bash
curl --user "$RFP_USERNAME" -X POST http://localhost:5500/api/rfps/create \
  -H "Content-Type: application/json" \
  -d '{
    "naturalLanguageInput": "I need to procure laptops and monitors for our new office. We need 50 laptops with at least 16GB RAM, SSD storage, and 50 27-inch monitors. Budget is around $75,000. We need delivery within 30 days."
  }'
```

## Other RFP Endpoints

### Get All RFPs
**GET** `/api/rfps`
- Query params: `?status=draft` (optional)

### Get RFP by ID
**GET** `/api/rfps/:id`

### Create RFP Manually
**POST** `/api/rfps`
```json
{
  "title": "RFP Title",
  "description": "Description",
  "rfp_number": "RFP-001",
  "status": "draft",
  "due_date": "2024-02-15",
  "created_by": "user@example.com"
}
```

### Update RFP
**PUT** `/api/rfps/:id`

### Delete RFP
**DELETE** `/api/rfps/:id`

### Send RFP to Vendors
**POST** `/api/rfps/:id/send`

Sends RFP invitation emails to vendors. If `vendor_ids` is provided, sends to those specific vendors. Otherwise, sends to all vendors associated with the RFP.

**Request Body:**
```json
{
  "vendor_ids": ["630000000000000000000001", "630000000000000000000002"],
  "sender_name": "John Doe",
  "sender_email": "john@example.com",
  "company_name": "Acme Corp"
}
```

**Response:**
```json
{
  "message": "SMTP accepted 2 of 2 messages.",
  "data": {
    "total": 2,
    "sent": 2,
    "failed": 0,
    "sent_vendor_ids": ["630000000000000000000001", "630000000000000000000002"],
    "failed_vendors": []
  }
}
```

**Example Request:**
```bash
curl --user "$RFP_USERNAME" -X POST http://localhost:5500/api/rfps/{rfp-id}/send \
  -H "Content-Type: application/json" \
  -d '{
    "vendor_ids": ["630000000000000000000001", "630000000000000000000002"],
    "sender_name": "John Doe",
    "sender_email": "john@example.com",
    "company_name": "Acme Corp"
  }'
```

**Notes:**
- If no `vendor_ids` are provided, emails are sent to all vendors associated with the RFP
- Email activity is stored in MongoDB. The response also includes `pending` and per-recipient `logs`.
- If at least one email is sent successfully, the RFP status is updated from 'draft' to 'sent'
- Failed email attempts are logged with error messages

## Review and conflict handling

- The frontend uses `POST /api/vendors/send-rfp` with `rfpId`, `vendorIds`, `subject`, `body` and a matching `preview` array of objects with `id`, `name` and `email`. A stale preview returns 409 before any delivery.
- For inbox processing use `POST /api/proposals/parse/email/:emailLogId` with `rfp_id`, `vendor_id` and optionally `manual: true` to copy message text instead of calling AI. Review the pending bid via `PUT /api/proposals/:id` with `status: "submitted"`, verified `proposal_text` and `expectedUpdatedAt` from the loaded bid. RFP updates also accept `expectedUpdatedAt`.
- Use `GET /api/rfps/:id/proposals/comparison`. Respect `rankingBlockedReason`. An unverified older quote can be reconfirmed from **Source text**. Only compare positive, unambiguous totals with an explicit currency code. For example, use `Total Price: USD 1250.00`.
- Read and append decisions at `/api/rfps/:id/decisions`. POST a `proposalId`, `reason`, `expectedQuote` matching the reviewed text and a unique UUID in `requestId`. Retry the same submission with the same ID. A conflict requires reviewing the current data.

## Error Handling

The API returns appropriate HTTP status codes:
- `401` - Authentication required
- `403` - Insufficient role or invalid origin
- `400` - Bad Request (missing or invalid input)
- `404` - Not Found
- `409` - Conflict (e.g., duplicate RFP number)
- `500` - Internal Server Error
- `503` - Service Unavailable (AI service not configured, or email service not configured)

## AI configuration

Set `AI_PROVIDER` to `openai` or `anthropic` and `AI_MODEL` to an enabled, compatible model on that account. Confirm structured output with synthetic data before any pilot. The isolated Mailpit demo uses manual authoring and review.
