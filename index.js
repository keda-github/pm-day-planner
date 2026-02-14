import Groq from "groq-sdk";
import OpenAI from "openai";
import readline from "readline";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration: Choose LLM provider ('groq' or 'openai')
const LLM_PROVIDER = process.env.LLM_PROVIDER || 'groq'; // Default to OpenAI

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY || 'YOUR_GROQ_KEY',
});

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || 'YOUR_OPENAI_KEY',
});

const PLANS_DIR = path.join(__dirname, 'plans');

// ==================== Date Utilities ====================

function getTodayDate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function validateDateFormat(dateString) {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;
  
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date) && 
         dateString === `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getPreviousDate(dateString) {
  const date = new Date(dateString);
  date.setDate(date.getDate() - 1);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ==================== File Utilities ====================

function getPlanFilePath(date) {
  return path.join(PLANS_DIR, `${date}.json`);
}

async function ensurePlansDirectory() {
  try {
    await fs.mkdir(PLANS_DIR, { recursive: true });
  } catch (error) {
    throw new Error(`Failed to create plans directory: ${error.message}`);
  }
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function readPlanFile(date) {
  const filePath = getPlanFilePath(date);
  if (!(await fileExists(filePath))) {
    return null;
  }
  
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    throw new Error(`Failed to read plan file: ${error.message}`);
  }
}

async function writePlanFile(date, planData) {
  await ensurePlansDirectory();
  const filePath = getPlanFilePath(date);
  try {
    await fs.writeFile(filePath, JSON.stringify(planData, null, 2), 'utf-8');
  } catch (error) {
    throw new Error(`Failed to write plan file: ${error.message}`);
  }
}

// ==================== File Discovery ====================

async function getAllPlanFiles() {
  await ensurePlansDirectory();
  try {
    const files = await fs.readdir(PLANS_DIR);
    const jsonFiles = files
      .filter(file => file.endsWith('.json'))
      .map(file => file.replace('.json', ''))
      .filter(date => validateDateFormat(date))
      .sort()
      .reverse(); // Most recent first
    return jsonFiles;
  } catch (error) {
    return [];
  }
}

async function findLastAvailableFile() {
  const files = await getAllPlanFiles();
  return files.length > 0 ? files[0] : null;
}

// ==================== Data Processing ====================

function combineInEntries(planData) {
  if (!planData.in || planData.in.length === 0) return '';
  
  return planData.in
    .map((entry, index) => {
      const time = new Date(entry.addedAt).toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: false 
      });
      return `[${time}] ${entry.plan}`;
    })
    .join('\n');
}

function combineOutEntries(planData) {
  if (!planData.out || planData.out.length === 0) return '';
  
  return planData.out
    .map((entry, index) => {
      const time = new Date(entry.addedAt).toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: false 
      });
      return `[${time}] ${entry.completed}`;
    })
    .join('\n');
}

function formatProposedPlan(aiResponse) {
  return {
    summary: aiResponse,
    generatedAt: new Date().toISOString()
  };
}

// ==================== User Interaction ====================

function promptUser(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer ? answer.trim() : '');
    });
  });
}

function displayPreviousPlan(planData, date) {
  if (!planData || !planData.proposedPlan) {
    return;
  }

  console.log('\n═══════════════════════════════════════════════════════');
  console.log(`📋 Previous Day's Proposed Plan (${date})`);
  console.log('═══════════════════════════════════════════════════════');
  console.log(planData.proposedPlan.summary || planData.proposedPlan);
  console.log('═══════════════════════════════════════════════════════\n');
}

// ==================== AI Integration ====================

function generateSummaryPrompt(combinedPlan, combinedCompleted) {
  return `You are a task planning assistant. Analyze the following plan and completed tasks, then provide a comprehensive summary.

Original Plan:
${combinedPlan || '(No plan entries)'}

Completed Tasks:
${combinedCompleted || '(No completed tasks)'}

Please provide a structured response with:
1. **Completed Tasks**: List all tasks that have been completed (match them to the original plan)
2. **Pending Tasks**: List all tasks that are still pending or incomplete
3. **Next Day Schedule**: Provide suggestions for scheduling remaining tasks for the next day, including priorities and time estimates
4. **Recommendations**: Any additional recommendations for better task management

Format your response clearly with sections and bullet points.`;
}

async function callLLM(prompt) {
  try {
    if (LLM_PROVIDER === 'openai') {
      const response = await openai.chat.completions.create({
        model: "gpt-4o", // Latest and most capable model
        messages: [
          { role: "user", content: prompt }
        ],
        temperature: 0.3, // Lower temperature for more consistent parsing
      });
      return response.choices[0].message.content;
    } else {
      // Default to Groq
      const response = await groq.chat.completions.create({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "user", content: prompt }
        ],
      });
      return response.choices[0].message.content;
    }
  } catch (error) {
    throw new Error(`${LLM_PROVIDER.toUpperCase()} API error: ${error.message}`);
  }
}

// Backward compatibility alias
const callGroqAPI = callLLM;

// ==================== Pending Tasks Extraction ====================

async function extractPendingTasks(proposedPlanSummary) {
  const prompt = `Extract all pending tasks from the following summary. Return ONLY a JSON array of task strings, one task per item. Do not include any explanations, just the JSON array.

Summary:
${proposedPlanSummary}

Example format: ["Task 1", "Task 2", "Task 3"]`;

  try {
    const response = await callGroqAPI(prompt);
    // Try to extract JSON array from response
    const jsonMatch = response.match(/\[.*\]/s);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    // Fallback: try to parse the entire response
    return JSON.parse(response);
  } catch (error) {
    // If parsing fails, try to extract tasks manually
    console.log('Warning: Could not parse pending tasks automatically. Using fallback method.');
    return extractPendingTasksFallback(proposedPlanSummary);
  }
}

function extractPendingTasksFallback(summary) {
  // Fallback: try to find tasks in "Pending Tasks" section
  const pendingMatch = summary.match(/\*\*Pending Tasks\*\*[\s\S]*?(?=\*\*|$)/i);
  if (pendingMatch) {
    const pendingSection = pendingMatch[0];
    // Extract bullet points or list items
    const tasks = pendingSection
      .split('\n')
      .filter(line => line.trim().match(/^[-*•]\s+|^\d+\.\s+/))
      .map(line => line.replace(/^[-*•]\s+|^\d+\.\s+/, '').trim())
      .filter(task => task.length > 0);
    return tasks;
  }
  return [];
}

async function selectPendingTasks(pendingTasks) {
  if (!pendingTasks || pendingTasks.length === 0) {
    return [];
  }

  console.log('\n═══════════════════════════════════════════════════════');
  console.log('📋 Pending Tasks from Previous Day');
  console.log('═══════════════════════════════════════════════════════');
  
  pendingTasks.forEach((task, index) => {
    console.log(`${index + 1}. ${task}`);
  });
  
  console.log('═══════════════════════════════════════════════════════');
  console.log('\nSelect tasks to add to today\'s plan:');
  console.log('  - Enter comma-separated numbers (e.g., 1,3,5)');
  console.log('  - Enter "all" to select all tasks');
  console.log('  - Enter "none" to skip');
  
  const selection = await promptUser('Your selection: ');
  const trimmedSelection = selection.toLowerCase().trim();
  
  if (trimmedSelection === 'none' || trimmedSelection === '') {
    return [];
  }
  
  if (trimmedSelection === 'all') {
    return pendingTasks;
  }
  
  // Parse comma-separated numbers
  const indices = trimmedSelection
    .split(',')
    .map(s => parseInt(s.trim()))
    .filter(n => !isNaN(n) && n >= 1 && n <= pendingTasks.length)
    .map(n => n - 1); // Convert to 0-based index
  
  if (indices.length === 0) {
    console.log('No valid tasks selected.');
    return [];
  }
  
  return indices.map(i => pendingTasks[i]);
}

async function parsePlanIntoActionItems(planText) {
  if (!planText || !planText.trim()) {
    return [];
  }

  const trimmedText = planText.trim();
  
  // Check for common separators that indicate multiple tasks
  const hasMultipleTaskIndicators = 
    /(?:^|\n|\.\s+)(?:\d+[\.\)]\s+|[-*•]\s+)/.test(trimmedText) ||  // Numbered or bulleted lists
    /\s+(?:and then|then|,\s*and|,\s*or|\s+and\s+|\s+or\s+)[\s,]/i.test(trimmedText) ||  // Sequential task indicators
    /;\s+/.test(trimmedText) ||  // Semicolon separator
    (trimmedText.split('\n').length > 1 && trimmedText.length > 50);  // Multiple long lines
  
  // If it's a very short text without clear task separators, return as-is
  if (!hasMultipleTaskIndicators && trimmedText.split(/\s+/).length < 10) {
    return [trimmedText];
  }

  const prompt = `Analyze the following plan text and extract all individual action items or tasks. Each action item should be a complete, meaningful task that can stand alone.

Plan text:
${trimmedText}

CRITICAL RULES:
- DO NOT split a single coherent sentence into multiple tasks unless there are clear separators
- DO NOT split by individual words - each task must be a complete thought
- Separate tasks when you see: "and then", "then", "and", connecting distinct actions
- Look for patterns like: "do X and then Y", "X, then Y", "X and Y"
- Each task should be a full sentence or phrase that makes sense on its own
- Clean up the task text (remove extra words like "and then", "then" from the beginning if they don't make sense alone)

Examples:
- Input: "run the command lines task for hosting service" → ["run the command lines task for hosting service"]
- Input: "review prs from abc and then attend scrum, then complete the command line implementation" → ["review prs from abc", "attend scrum", "complete the command line implementation"]
- Input: "implement www support for cdn" → ["implement www support for cdn"]
- Input: "implement www support and cdn support" → ["implement www support", "implement cdn support"]
- Input: "Review code and write tests" → ["Review code", "write tests"]

Return ONLY a JSON array of strings. Do not include explanations.`;

  try {
    const response = await callGroqAPI(prompt);
    // Try to extract JSON array from response
    const jsonMatch = response.match(/\[.*\]/s);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const filtered = parsed.filter(item => typeof item === 'string' && item.trim().length > 0);
        
        // Validation: if we got too many items from a short text, it's probably wrong
        // If average item length is very short (< 5 chars), likely over-split
        const avgLength = filtered.reduce((sum, item) => sum + item.length, 0) / filtered.length;
        if (avgLength < 5 && filtered.length > 1) {
          // Probably over-split, return as single task
          return [trimmedText];
        }
        
        return filtered;
      }
    }
    // Fallback: try to parse the entire response
    const parsed = JSON.parse(response);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const filtered = parsed.filter(item => typeof item === 'string' && item.trim().length > 0);
      const avgLength = filtered.reduce((sum, item) => sum + item.length, 0) / filtered.length;
      if (avgLength < 5 && filtered.length > 1) {
        return [trimmedText];
      }
      return filtered;
    }
  } catch (error) {
    // Fallback: try to extract tasks manually
    return parsePlanIntoActionItemsFallback(trimmedText);
  }
  
  return parsePlanIntoActionItemsFallback(trimmedText);
}

function parsePlanIntoActionItemsFallback(planText) {
  // Fallback: try to split by common delimiters and patterns
  const tasks = [];
  
  // Split by newlines first
  const lines = planText.split('\n').map(line => line.trim()).filter(line => line.length > 0);
  
  // If only one line
  if (lines.length === 1) {
    const line = lines[0];
    
    // Try splitting by sequential task indicators
    // Handle: "X and then Y", "X, then Y", "X then Y"
    if (/(?:,\s*)?(?:and\s+)?then\s+/i.test(line)) {
      const parts = line.split(/(?:,\s*)?(?:and\s+)?then\s+/i).map(p => p.trim()).filter(p => p.length > 5);
      if (parts.length > 1) {
        return parts;
      }
    }
    
    // Handle: "X and Y" (but only if meaningful tasks)
    if (/\s+and\s+/i.test(line) && line.length > 30) {
      const parts = line.split(/\s+and\s+/i).map(p => p.trim()).filter(p => p.length > 5);
      if (parts.length > 1 && parts.length <= 5) { // Reasonable number of tasks
        return parts;
      }
    }
    
    // Handle: "X, Y, and Z" or "X; Y"
    if (/[,;]\s*/.test(line) && line.length > 30) {
      const parts = line.split(/[,;]\s+(?:and\s+)?/).map(p => p.trim()).filter(p => p.length > 5);
      if (parts.length > 1 && parts.length <= 5) {
        return parts;
      }
    }
    
    // Otherwise, treat as single task
    return [line];
  }
  
  // Multiple lines - process each
  for (const line of lines) {
    // Check if line starts with bullet points or numbers
    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    const numberMatch = line.match(/^\d+[\.\)]\s+(.+)$/);
    
    if (bulletMatch) {
      tasks.push(bulletMatch[1].trim());
    } else if (numberMatch) {
      tasks.push(numberMatch[1].trim());
    } else {
      // Try same splitting logic as single line
      if (/(?:,\s*)?(?:and\s+)?then\s+/i.test(line)) {
        const parts = line.split(/(?:,\s*)?(?:and\s+)?then\s+/i).map(p => p.trim()).filter(p => p.length > 5);
        if (parts.length > 1) {
          tasks.push(...parts);
          continue;
        }
      }
      
      if (/\s+and\s+/i.test(line) && line.length > 30) {
        const parts = line.split(/\s+and\s+/i).map(p => p.trim()).filter(p => p.length > 5);
        if (parts.length > 1 && parts.length <= 5) {
          tasks.push(...parts);
          continue;
        }
      }
      
      // No clear separator, treat entire line as one task
      tasks.push(line);
    }
  }
  
  return tasks.length > 0 ? tasks : [planText];
}


// ==================== Mode Handlers ====================

async function handleInMode() {
  const today = getTodayDate();
  
  // Find last available file and show proposed plan if exists
  const lastFileDate = await findLastAvailableFile();
  let lastPlanData = null;
  if (lastFileDate && lastFileDate !== today) {
    lastPlanData = await readPlanFile(lastFileDate);
    if (lastPlanData) {
      displayPreviousPlan(lastPlanData, lastFileDate);
    }
  }

  // Check if today's file exists
  const existingPlan = await readPlanFile(today);
  
  let planText;
  if (existingPlan) {
    // Append mode
    planText = await promptUser('Enter additional tasks/plan (will be appended): ');
    if (!planText) {
      console.log('No input provided. Exiting.');
      return;
    }

    // Parse plan text into individual action items
    console.log('\n[Parsing plan into action items...]');
    const actionItems = await parsePlanIntoActionItems(planText);
    
    // Add each action item as a separate entry
    const timestamp = new Date().toISOString();
    actionItems.forEach(item => {
      existingPlan.in.push({
        plan: item,
        addedAt: timestamp
      });
    });
    
    existingPlan.updatedAt = new Date().toISOString();

    await writePlanFile(today, existingPlan);
    console.log(`Plan updated for ${today} (${existingPlan.in.length} entries in 'in', ${actionItems.length} new action items added)`);
  } else {
    // New file mode - always show two prompts
    const initialTasks = [];
    
    // First prompt: Select pending tasks from previous day (if available)
    let hasPendingTasks = false;
    if (lastPlanData && lastPlanData.proposedPlan && lastPlanData.proposedPlan.summary) {
      try {
        console.log('\n[Extracting pending tasks from previous day...]');
        const pendingTasks = await extractPendingTasks(lastPlanData.proposedPlan.summary);
        
        if (pendingTasks && pendingTasks.length > 0) {
          hasPendingTasks = true;
          const selectedTasks = await selectPendingTasks(pendingTasks);
          
          if (selectedTasks && selectedTasks.length > 0) {
            // Tasks from LLM extraction are already individual action items, no need to parse again
            const timestamp = new Date().toISOString();
            selectedTasks.forEach(task => {
              initialTasks.push({
                plan: task,
                addedAt: timestamp
              });
            });
            console.log(`✓ ${selectedTasks.length} action item(s) added from previous day's pending tasks.`);
          } else {
            console.log('No tasks selected from previous day.');
          }
        }
      } catch (error) {
        console.log(`Warning: Could not process pending tasks: ${error.message}`);
      }
    }

    // Second prompt: Get user's new tasks/plan for today (always shown)
    if (hasPendingTasks) {
      console.log('');
    }
    planText = await promptUser('Enter your new tasks/plan for today: ');
    
    if (!planText && initialTasks.length === 0) {
      console.log('No input provided. Exiting.');
      return;
    }

    // Parse user's input into individual action items
    if (planText) {
      console.log('\n[Parsing plan into action items...]');
      const actionItems = await parsePlanIntoActionItems(planText);
      const timestamp = new Date().toISOString();
      actionItems.forEach(item => {
        initialTasks.push({
          plan: item,
          addedAt: timestamp
        });
      });
      console.log(`✓ ${actionItems.length} action item(s) parsed and added.`);
    }

    const newPlan = {
      date: today,
      in: initialTasks,
      out: [],
      proposedPlan: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    await writePlanFile(today, newPlan);
    console.log(`\nPlan saved for ${today}`);
  }
}

async function handleOutMode() {
  let targetDate = getTodayDate();
  let planData = await readPlanFile(targetDate);

  // If no file for today, ask for date
  if (!planData) {
    while (true) {
      const dateInput = await promptUser('No plan found for today. Enter date (format: YYYY-MM-DD): ');
      if (!validateDateFormat(dateInput)) {
        console.log('Invalid date format. Please use YYYY-MM-DD format.');
        continue;
      }
      
      planData = await readPlanFile(dateInput);
      if (!planData) {
        console.log(`No plan found for ${dateInput}. Please try another date.`);
        continue;
      }
      
      targetDate = dateInput;
      break;
    }
  }

  // Validate that 'in' array has entries
  if (!planData.in || planData.in.length === 0) {
    console.log('No plan entries found. Please add plan first using "in" mode.');
    return;
  }

  // Get completed tasks from user
  const completedText = await promptUser('Enter the tasks you have completed: ');
  if (!completedText) {
    console.log('No input provided. Exiting.');
    return;
  }

  // Append to 'out' array
  if (!planData.out) {
    planData.out = [];
  }
  planData.out.push({
    completed: completedText,
    addedAt: new Date().toISOString()
  });

  // Combine all entries
  const combinedPlan = combineInEntries(planData);
  const combinedCompleted = combineOutEntries(planData);

  // Generate AI summary
  console.log('\n[AI processing...]\n');
  
  try {
    const prompt = generateSummaryPrompt(combinedPlan, combinedCompleted);
    const aiResponse = await callGroqAPI(prompt);
    
    // Save proposed plan
    planData.proposedPlan = formatProposedPlan(aiResponse);
    planData.updatedAt = new Date().toISOString();
    
    await writePlanFile(targetDate, planData);

    // Display summary
    console.log('═══════════════════════════════════════════════════════');
    console.log('📊 Task Summary Generated');
    console.log('═══════════════════════════════════════════════════════');
    console.log(aiResponse);
    console.log('\nProposed plan saved to file.');
  } catch (error) {
    console.error(`Error generating summary: ${error.message}`);
    // Still save the 'out' entry even if AI fails
    planData.updatedAt = new Date().toISOString();
    await writePlanFile(targetDate, planData);
    console.log('Completed tasks saved, but summary generation failed.');
  }
}

// ==================== Main ====================

async function main() {
  const args = process.argv.slice(2);
  const mode = args[0];

  if (!mode || (mode !== 'in' && mode !== 'out')) {
    console.log('Usage: node index.js <in|out>');
    console.log('  in  - Add or append tasks/plan for today');
    console.log('  out - Log completed tasks and generate AI summary');
    process.exit(1);
  }

  try {
    if (mode === 'in') {
      await handleInMode();
    } else if (mode === 'out') {
      await handleOutMode();
    }
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

main();

