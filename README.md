# Planner Tool - Usage Documentation

## Overview

The Planner Tool is a command-line application that helps users manage their daily tasks and plans. It uses AI (via Groq SDK) to analyze completed tasks and generate summaries with recommendations for the next day.

## Features

- **Input Mode (`in`)**: Add and append daily tasks/plans
- **Output Mode (`out`)**: Log completed tasks and generate AI-powered summaries
- **Unified File Structure**: Single file per date storing plans, completed tasks, and AI-generated proposals
- **Previous Day Notification**: Shows proposed plan from previous day when starting new day
- **Append Support**: Both `in` and `out` modes support appending multiple entries per day

## File Structure

### Directory Structure
```
planner/
├── index.js (main script)
├── package.json
├── usage.md (this file)
└── plans/ (auto-created directory)
    ├── 2024-01-14.json
    ├── 2024-01-15.json
    └── ...
```

### JSON File Format

Each date has a single JSON file (`plans/YYYY-MM-DD.json`) with the following structure:

```json
{
  "date": "2024-01-15",
  "in": [
    {
      "plan": "Complete the API integration, write unit tests",
      "addedAt": "2024-01-15T09:00:00.000Z"
    },
    {
      "plan": "Review PRs, attend standup meeting",
      "addedAt": "2024-01-15T14:30:00.000Z"
    }
  ],
  "out": [
    {
      "completed": "Completed API integration, wrote unit tests",
      "addedAt": "2024-01-15T16:00:00.000Z"
    },
    {
      "completed": "Attended standup meeting",
      "addedAt": "2024-01-15T17:30:00.000Z"
    }
  ],
  "proposedPlan": {
    "summary": "AI-generated summary here...",
    "completedTasks": ["task1", "task2"],
    "pendingTasks": ["task3", "task4"],
    "nextDaySchedule": "Suggestions for next day...",
    "generatedAt": "2024-01-15T18:00:00.000Z"
  },
  "createdAt": "2024-01-15T09:00:00.000Z",
  "updatedAt": "2024-01-15T18:00:00.000Z"
}
```

### Field Descriptions

- **`date`**: The date in `YYYY-MM-DD` format
- **`in`**: Array of plan entries, each with:
  - `plan`: Plain text plan/tasks entered by user
  - `addedAt`: ISO timestamp when entry was added
- **`out`**: Array of completed task entries, each with:
  - `completed`: Plain text completed tasks entered by user
  - `addedAt`: ISO timestamp when entry was added
- **`proposedPlan`**: AI-generated summary (null if not generated yet), containing:
  - `summary`: Full AI response
  - `completedTasks`: Extracted list of completed tasks
  - `pendingTasks`: Extracted list of pending tasks
  - `nextDaySchedule`: Suggestions for next day scheduling
  - `generatedAt`: ISO timestamp when summary was generated
- **`createdAt`**: ISO timestamp when file was first created
- **`updatedAt`**: ISO timestamp when file was last modified

## Usage

### Input Mode (`in`)

Add or append tasks/plans for a day.

#### Basic Usage
```bash
node index.js in
```

#### Behavior

1. **First Entry of the Day**:
   - Finds the last available file (previous day)
   - If previous day's file has a `proposedPlan`, displays it as notification
   - Prompts: "Enter your tasks/plan for today:"
   - Creates new file with first entry
   - Confirms: "Plan saved for YYYY-MM-DD"

2. **Appending to Existing File**:
   - Reads existing file for today
   - Prompts: "Enter additional tasks/plan (will be appended):"
   - Appends new entry to `in` array
   - Updates `updatedAt` timestamp
   - Confirms: "Plan updated for YYYY-MM-DD (X entries in 'in')"

#### Example Flow

**First entry:**
```bash
$ node index.js in

═══════════════════════════════════════════════════════
📋 Previous Day's Proposed Plan (2024-01-14)
═══════════════════════════════════════════════════════
Completed Tasks: API integration, unit tests
Pending Tasks: Code review, documentation
Next Day Schedule: Focus on code review in morning...

═══════════════════════════════════════════════════════

Enter your tasks/plan for today: 
> Complete code review, write documentation
Plan saved for 2024-01-15
```

**Appending:**
```bash
$ node index.js in
Enter additional tasks/plan (will be appended): 
> Attend team meeting, prepare presentation
Plan updated for 2024-01-15 (2 entries in 'in')
```

### Output Mode (`out`)

Log completed tasks and generate AI-powered summary.

#### Basic Usage
```bash
node index.js out
```

#### Behavior

1. **With Today's File**:
   - Checks if today's file exists
   - Reads the file
   - Validates that `in` array has entries
   - Prompts: "Enter the tasks you have completed:"
   - Appends to `out` array
   - Combines all `in` entries and all `out` entries
   - Generates AI prompt and calls Groq API
   - Saves `proposedPlan` to file
   - Displays AI-generated summary

2. **Without Today's File**:
   - Prompts: "No plan found for today. Enter date (format: YYYY-MM-DD):"
   - Validates date format
   - Checks if file exists for that date
   - Proceeds with same flow as above

#### Example Flow

**First completion entry:**
```bash
$ node index.js out
Enter the tasks you have completed:
> Completed code review, wrote documentation

[AI processing...]

═══════════════════════════════════════════════════════
📊 Task Summary Generated
═══════════════════════════════════════════════════════
**Completed Tasks:**
- Completed code review
- Wrote documentation

**Pending Tasks:**
- Attend team meeting
- Prepare presentation

**Next Day Schedule:**
- Morning: Focus on team meeting preparation
- Afternoon: Complete presentation slides

**Recommendations:**
- Consider breaking down large tasks into smaller chunks
- Allocate buffer time for unexpected interruptions

Proposed plan saved to file.
```

**Appending completion:**
```bash
$ node index.js out
Enter the tasks you have completed:
> Attended team meeting

[AI processing with all 'in' and 'out' entries...]

[Display updated summary]
Proposed plan updated in file.
```

## Implementation Details

### Core Functions

#### Date Utilities
- `getTodayDate()`: Returns today's date in `YYYY-MM-DD` format
- `validateDateFormat(dateString)`: Validates date format
- `getPreviousDate(date)`: Returns previous date in `YYYY-MM-DD` format
- `dateToTimestamp(date)`: Converts date string to Date object

#### File Utilities
- `getPlanFilePath(date)`: Returns file path for given date
- `fileExists(filePath)`: Checks if file exists
- `ensurePlansDirectory()`: Creates `plans/` directory if missing
- `readPlanFile(date)`: Reads and parses JSON file, returns object or null
- `writePlanFile(date, planData)`: Saves JSON data to file

#### File Discovery
- `findLastAvailableFile()`: Finds most recent plan file in `plans/` directory
- `getAllPlanFiles()`: Returns array of all plan file dates (sorted)

#### Data Processing
- `combineInEntries(planData)`: Combines all `in` entries into single text
- `combineOutEntries(planData)`: Combines all `out` entries into single text
- `formatProposedPlan(aiResponse)`: Structures AI response into `proposedPlan` format

#### User Interaction
- `promptUser(question)`: Prompts user and returns input string
- `displayPreviousPlan(planData, date)`: Displays previous day's proposed plan

#### Mode Handlers
- `handleInMode()`: Main logic for `in` mode
- `handleOutMode()`: Main logic for `out` mode

#### AI Integration
- `generateSummaryPrompt(combinedPlan, combinedCompleted)`: Creates AI prompt
- `callGroqAPI(prompt)`: Calls Groq API and returns response

### AI Prompt Structure

When generating summary in `out` mode, the following prompt is sent to Groq:

```
You are a task planning assistant. Analyze the following plan and completed tasks, then provide a comprehensive summary.

Original Plan:
[Combined text from all 'in' entries]

Completed Tasks:
[Combined text from all 'out' entries]

Please provide a structured response with:
1. **Completed Tasks**: List all tasks that have been completed (match them to the original plan)
2. **Pending Tasks**: List all tasks that are still pending or incomplete
3. **Next Day Schedule**: Provide suggestions for scheduling remaining tasks for the next day, including priorities and time estimates
4. **Recommendations**: Any additional recommendations for better task management

Format your response clearly with sections and bullet points.
```

## Error Handling

### Input Mode Errors
- **No previous file**: Skips notification, proceeds normally
- **Previous file has no `proposedPlan`**: Skips notification
- **Invalid JSON in existing file**: Shows error message
- **Empty input**: Validates and re-prompts user
- **File write errors**: Shows error message

### Output Mode Errors
- **No file for today**: Prompts user for date
- **Invalid date format**: Re-prompts with format example
- **File doesn't exist for provided date**: Shows error message
- **No `in` entries in file**: Warns user to add plan first
- **AI API failure**: Shows error, doesn't save `proposedPlan`
- **Empty completed input**: Warns or proceeds based on implementation

### General Errors
- **Directory creation failure**: Shows error message
- **File read/write errors**: Shows descriptive error
- **JSON parse errors**: Handles gracefully with error message

## Dependencies

### Required
- `groq-sdk`: ^0.37.0 (for AI integration)

### Built-in Node.js Modules
- `readline`: For user input
- `fs/promises`: For async file operations
- `path`: For path handling

## Date Format

All dates use the `YYYY-MM-DD` format (e.g., `2024-01-15`). This format is used for:
- Filenames: `plans/YYYY-MM-DD.json`
- Date validation
- User input when prompted for date
- Internal date storage in JSON files

## Best Practices

1. **Daily Workflow**:
   - Start day with `node index.js in` to see previous day's proposed plan
   - Add tasks throughout the day using `in` mode
   - End day with `node index.js out` to log completions and get summary

2. **Multiple Entries**:
   - You can add multiple plan entries per day using `in` mode
   - You can log multiple completion entries per day using `out` mode
   - Each entry is timestamped and preserved

3. **File Management**:
   - Files are automatically created in `plans/` directory
   - Each file represents one day's data
   - Files are never automatically deleted (manual cleanup if needed)

4. **AI Summary**:
   - Summary is regenerated each time you use `out` mode
   - Previous summaries are overwritten with latest analysis
   - Summary includes all `in` and `out` entries up to that point

## Future Enhancements (Potential)

- View mode to display plan without modification
- Edit mode to modify existing entries
- Delete mode to remove entries
- Search functionality across all plan files
- Export functionality to generate reports
- Integration with calendar applications
- Task priority and categorization
- Time tracking integration

