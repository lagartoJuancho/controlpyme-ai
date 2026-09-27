#!/usr/bin/env node
/**
 * Supervisor result reporter
 * 
 * Reports autonomous delivery supervisor results back to GitHub
 * as PR comments, issue comments, or workflow annotations.
 */

import { execSync } from 'node:child_process';

async function main() {
  const args = process.argv.slice(2);
  const resultType = args[0]; // SUCCESS | FAILURE | MANUAL_INTERVENTION_REQUIRED
  const context = JSON.parse(args[1] || '{}');
  
  console.log('Reporting supervisor result:', resultType);
  console.log('Context:', context);
  
  switch (resultType) {
    case 'SUCCESS':
      await reportSuccess(context);
      break;
    case 'FAILURE':
      await reportFailure(context);
      break;
    case 'MANUAL_INTERVENTION_REQUIRED':
      await reportManualInterventionRequired(context);
      break;
    default:
      console.error('Unknown result type:', resultType);
      process.exit(1);
  }
}

async function reportSuccess(context) {
  console.log('Autonomous delivery cycle completed successfully');
  
  if (context.pr) {
    // Post success comment to PR
    const comment = `✅ Autonomous delivery cycle completed successfully.

- Action: ${context.action}
- PR: #${context.pr}
${context.merged ? '- Status: Merged' : ''}
${context.nextIssue ? `- Next: Issue #${context.nextIssue}` : ''}

Timestamp: ${new Date().toISOString()}`;
    
    try {
      execCommand(`gh pr comment ${context.pr} --body "${escapeComment(comment)}"`);
    } catch (error) {
      console.error('Failed to post PR comment:', error.message);
    }
  }
  
  if (context.issue) {
    // Post comment to issue
    const comment = `🚀 Implementation started by autonomous delivery supervisor.

Timestamp: ${new Date().toISOString()}`;
    
    try {
      execCommand(`gh issue comment ${context.issue} --body "${escapeComment(comment)}"`);
    } catch (error) {
      console.error('Failed to post issue comment:', error.message);
    }
  }
}

async function reportFailure(context) {
  console.error('Autonomous delivery cycle failed');
  console.error('Context:', context);
  
  // Post failure annotation
  console.log('::error::Autonomous delivery cycle failed:', context.reason);
}

async function reportManualInterventionRequired(context) {
  console.log('Manual intervention required');
  
  const issue = context.issue || context.pr;
  
  if (issue) {
    const comment = `⚠️ MANUAL_INTERVENTION_REQUIRED

**Blocker:** ${context.reason}

**Details:**
${JSON.stringify(context, null, 2)}

**Required Action:**
${context.requiredAction || 'Review and resolve the blocker above.'}

**Attempts Made:** ${context.attempts || 'N/A'}

@lagartoJuancho - Your attention is required to proceed.

Timestamp: ${new Date().toISOString()}`;
    
    try {
      if (context.pr) {
        execCommand(`gh pr comment ${context.pr} --body "${escapeComment(comment)}"`);
      } else {
        execCommand(`gh issue comment ${issue} --body "${escapeComment(comment)}"`);
      }
    } catch (error) {
      console.error('Failed to post comment:', error.message);
    }
  }
  
  console.log('::warning::Manual intervention required:', context.reason);
}

function escapeComment(text) {
  return text.replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function execCommand(cmd) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

main().catch((error) => {
  console.error('Reporter failed:', error);
  process.exit(1);
});
