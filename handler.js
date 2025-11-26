const express = require('express');
const supabase = require('./supabase');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(express.json());


const proofDir = path.join(__dirname, 'proof');
if (!fs.existsSync(proofDir)) {
  fs.mkdirSync(proofDir);
}

const logFile = path.join(proofDir, 'execution.log');


function log(message, level = 'INFO') {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${level}: ${message}\n`;
  console.log(logMessage);
  fs.appendFileSync(logFile, logMessage);
}


function validatePayload(payload) {
  const required = ['callId', 'timestamp', 'caller', 'structuredOutput'];
  for (const field of required) {
    if (!payload[field]) {
      throw new Error(`Missing required field: ${field}`);
    }
  }

  if (!payload.caller.phone || !payload.caller.name || !payload.caller.email) {
    throw new Error('Missing required caller fields');
  }

  if (!payload.structuredOutput.intakeType || 
      !payload.structuredOutput.category || 
      !payload.structuredOutput.urgency) {
    throw new Error('Missing required structuredOutput fields');
  }
}


function normalizePayload(payload) {
  return {
    call_id: payload.callId,
    intake_type: payload.structuredOutput?.intakeType || null,
    category: payload.structuredOutput?.category || null,
    urgency: payload.structuredOutput?.urgency || null,


    description: payload.structuredOutput?.issue?.description || null,
    location: payload.structuredOutput?.issue?.location || null,
    started: payload.structuredOutput?.issue?.started || null,


    tenant_id: payload.structuredOutput?.property?.tenantId || null,
    tenant_name: payload.structuredOutput?.property?.tenantName || null,
    property_address: payload.structuredOutput?.property?.address || null,


    caller_phone: payload.caller?.phone || null,
    caller_name: payload.caller?.name || null,
    caller_email: payload.caller?.email || null,


    lead_quality_score: payload.structuredOutput?.meta?.leadQualityScore || null
  };
}




async function triggerWebhook(callId) {
  const webhookPayload = {
    status: "workflow_triggered",
    callId: callId,
    action: "intake_recorded",
    timestamp: new Date().toISOString()
  };

  log(`Webhook attempt for callId: ${callId}`, 'WEBHOOK_ATTEMPT');

  try {
    const response = await axios.post(process.env.WEBHOOK_URL, webhookPayload, {
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 10000
    });

    log(`Webhook successful - Status: ${response.status}`, 'WEBHOOK_SUCCESS');
    return true;
  } catch (error) {
    log(`Webhook failed: ${error.message}`, 'ERROR');
    

    log('Retrying webhook...', 'WEBHOOK_RETRY');
    try {
      const retryResponse = await axios.post(process.env.WEBHOOK_URL, webhookPayload, {
        headers: {
          'Content-Type': 'application/json'
        },
        timeout: 10000
      });
      log(`Webhook retry successful - Status: ${retryResponse.status}`, 'WEBHOOK_SUCCESS');
      return true;
    } catch (retryError) {
      log(`Webhook retry failed: ${retryError.message}`, 'ERROR');
      return false;
    }
  }
}


async function insertToSupabase(normalizedData) {
  log(`Insert attempt for callId: ${normalizedData.call_id}`, 'INSERT_ATTEMPT');

  const { data, error } = await supabase
    .from('intake_test')
    .upsert([normalizedData], {
      
    })
    .select();

  if (error) {
    log(`Insert failed: ${error.message}`, 'ERROR');
    throw error;
  }

  log(`Insert successful - Row ID: ${data[0]?.id}`, 'INSERT_SUCCESS');
  return data[0];
}


app.post('/test-webhook', async (req, res) => {
  try {
    // Use the exact payload from the requirements
    const payload = {
      "callId": "233a020b-d250-47f2-836a-3b465997f38e",
      "timestamp": "2025-11-25T18:22:41Z",
      "caller": {
        "phone": "+15551234567",
        "name": "Nathan Wolf",
        "email": "nathanwolf100@gmail.com"
      },
      "structuredOutput": {
        "intakeType": "maintenance",
        "category": "plumbing",
        "urgency": "high",
        "issue": {
          "description": "Water leaking under the sink",
          "location": "kitchen",
          "started": "1 hour ago",
          "images": null
        },
        "property": {
          "address": "123 Main St Unit 4B",
          "tenantName": "John Doe",
          "tenantId": "T-98412"
        },
        "meta": {
          "qualified": false,
          "leadQualityScore": 3,
          "nextAction": "send_confirmation_email",
          "callSummary": "Tenant reported an urgent plumbing leak under the sink."
        }
      }
    };

    log('Starting webhook processing', 'PROCESS_START');


    validatePayload(payload);


    const normalizedData = normalizePayload(payload);
    log('Payload normalized successfully', 'NORMALIZATION_SUCCESS');


    const insertedData = await insertToSupabase(normalizedData);


    const webhookSuccess = await triggerWebhook(payload.callId);

    res.json({
      status: 'success',
      message: 'Webhook processed successfully',
      data: insertedData,
      webhookTriggered: webhookSuccess
    });

  } catch (error) {
    log(`Processing failed: ${error.message}`, 'ERROR');
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
});


app.post('/webhook', async (req, res) => {
  try {
    const payload = req.body;
    log('Received external webhook call', 'EXTERNAL_WEBHOOK');

    // Validate payload
    validatePayload(payload);

    // Normalize data
    const normalizedData = normalizePayload(payload);
    log('Payload normalized successfully', 'NORMALIZATION_SUCCESS');

    // Insert to Supabase
    const insertedData = await insertToSupabase(normalizedData);

    // Trigger webhook
    const webhookSuccess = await triggerWebhook(payload.callId);

    res.json({
      status: 'success',
      message: 'Webhook processed successfully',
      data: insertedData,
      webhookTriggered: webhookSuccess
    });

  } catch (error) {
    log(`External webhook processing failed: ${error.message}`, 'ERROR');
    res.status(500).json({
      status: 'error',
      message: error.message
    });
  }
});




const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  log(`Server running on port ${PORT}`, 'SERVER_START');
  console.log(`Webhook processor running on http://localhost:${PORT}`);
  console.log('Test endpoint: POST http://localhost:1000/test-webhook');
  console.log('Generic webhook endpoint: POST http://localhost:1000/webhook');
});

module.exports = app;





