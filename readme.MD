📘 README — Webhook Intake Processor

This service implements a Maintenance Intake Webhook Processor designed to reliably handle intake data from external systems.
It performs the following operations:

Receives and validates incoming webhook requests

Normalizes payloads into a consistent database structure

Inserts intake records into Supabase

Triggers a follow-up workflow webhook after successful insertion

Stores processing logs inside /proof/execution.log

Available Endpoints
Endpoint	Description
POST /webhook	Production endpoint for all external webhook calls
POST /test-webhook	Internal testing endpoint that uses a predefined sample payload



📦 1. Installation

Install project dependencies:

npm install

⚙️ 2. Environment Configuration

Create a .env file in the project root and include the following variables:

SUPABASE_URL=<your-supabase-url>
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>

WEBHOOK_URL=https://webhook.site/88c63b6b-a9e4-469a-b9d3-d14bff564f69

PORT=3000




🚀 3. Running the Server

Start the development server:

npm run dev