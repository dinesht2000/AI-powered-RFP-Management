# RFP Generation API Usage

## Overview

The RFP (Request for Proposal) generation API allows you to convert natural language procurement needs into structured RFP documents using AI.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Create a `.env` file in the backend directory with:
   ```env
   AI_PROVIDER=openai  # or 'anthropic'
   OPENAI_API_KEY=your_key_here  # if using OpenAI
   # OR
   ANTHROPIC_API_KEY=your_key_here  # if using Anthropic
   
   # Email Configuration (choose one option):
   # Option 1: SMTP
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=your-email@gmail.com
   SMTP_PASS=your-app-password
   EMAIL_FROM_ADDRESS=noreply@example.com
   EMAIL_FROM_NAME=RFP Management System
   
   # Option 2: SendGrid
   # EMAIL_PROVIDER=sendgrid
   # EMAIL_API_KEY=your-sendgrid-api-key
   
   # Option 3: Resend
   # EMAIL_PROVIDER=resend
   # EMAIL_API_KEY=your-resend-api-key
   ```

3. **Start the server:**
   ```bash
   npm run dev
   ```

## API Endpoints

### Generate RFP from Natural Language

**POST** `/api/rfps/create`

Converts natural language procurement requests into structured RFP documents.

**Request Body:**
```json
{
  "naturalLanguageInput": "I need to procure laptops and monitors for our new office. We need 50 laptops with at least 16GB RAM, SSD storage, and 50 27-inch monitors. Budget is around $75,000. We need delivery within 30 days. Payment terms are net 30.",
  "createdBy": "user@example.com"  // optional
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
curl -X POST http://localhost:5000/api/rfps/create \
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
  "vendor_ids": ["vendor-uuid-1", "vendor-uuid-2"],  // optional: specific vendors to send to
  "sender_name": "John Doe",  // optional
  "sender_email": "john@example.com",  // optional
  "company_name": "Acme Corp"  // optional
}
```

**Response:**
```json
{
  "message": "RFP sent to 2 vendor(s)",
  "data": {
    "total": 2,
    "sent": 2,
    "failed": 0,
    "sent_vendor_ids": ["vendor-uuid-1", "vendor-uuid-2"],
    "failed_vendors": []
  }
}
```

**Example Request:**
```bash
curl -X POST http://localhost:5000/api/rfps/{rfp-id}/send \
  -H "Content-Type: application/json" \
  -d '{
    "vendor_ids": ["vendor-uuid-1", "vendor-uuid-2"],
    "sender_name": "John Doe",
    "sender_email": "john@example.com",
    "company_name": "Acme Corp"
  }'
```

**Notes:**
- If no `vendor_ids` are provided, emails are sent to all vendors associated with the RFP
- All email sends are logged in the `email_logs` table
- If at least one email is sent successfully, the RFP status is updated from 'draft' to 'sent'
- Failed email attempts are logged with error messages

## Error Handling

The API returns appropriate HTTP status codes:
- `400` - Bad Request (missing or invalid input)
- `404` - Not Found
- `409` - Conflict (e.g., duplicate RFP number)
- `500` - Internal Server Error
- `503` - Service Unavailable (AI service not configured, or email service not configured)

## Supported AI Providers

- **OpenAI**: Uses GPT-4 Turbo (default) or specified model
- **Anthropic**: Uses Claude 3.5 Sonnet (default) or specified model

Both providers are configured to return structured JSON responses with extracted RFP information.

