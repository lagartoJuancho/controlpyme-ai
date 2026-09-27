#!/usr/bin/env node
/**
 * Review blocker analyzer
 * 
 * Analyzes review comments and CI failures to determine if they represent
 * IMPLEMENTATION_BLOCKED (autonomous remediation) or genuine blockers requiring
 * MANUAL_INTERVENTION_REQUIRED.
 */

import { execSync } from 'node:child_process';

const GENUINE_BLOCKER_PATTERNS = [
  /product.?decision/i,
  /architecture.?decision/i,
  /security.?review/i,
  /credentials?/i,
  /secrets?/i,
  /authorization/i,
  /out.?of.?scope/i,
  /needs.?product/i,
  /needs.?architecture/i,
  /manual.?intervention/i,
];

async function main() {
  const args = process.argv.slice(2);
  const prNumber = args[0];
  
  if (!prNumber) {
    console.error('Usage: review-blocker.mjs <pr-number>');
    process.exit(1);
  }
  
  console.log('Analyzing blockers for PR:', prNumber);
  
  const analysis = await analyzeBlockers(prNumber);
  console.log(JSON.stringify(analysis, null, 2));
  
  process.exit(analysis.isGenuineBlocker ? 1 : 0);
}

async function analyzeBlockers(prNumber) {
  const analysis = {
    pr: prNumber,
    isGenuineBlocker: false,
    blockerType: null,
    reasons: [],
    reviewComments: [],
    failedChecks: [],
  };
  
  // Get PR reviews
  try {
    const reviewsJson = execCommand(
      `gh pr view ${prNumber} --json reviews --jq '.reviews'`
    );
    const reviews = JSON.parse(reviewsJson);
    
    for (const review of reviews) {
      if (review.state === 'CHANGES_REQUESTED' && review.body) {
        analysis.reviewComments.push(review.body);
        
        // Check if review mentions genuine blocker patterns
        for (const pattern of GENUINE_BLOCKER_PATTERNS) {
          if (pattern.test(review.body)) {
            analysis.isGenuineBlocker = true;
            analysis.blockerType = 'REVIEW_BLOCKER';
            analysis.reasons.push(`Review comment matches genuine blocker pattern: ${pattern}`);
          }
        }
      }
    }
  } catch (error) {
    console.error('Failed to fetch reviews:', error.message);
  }
  
  // Get PR check status
  try {
    const checksJson = execCommand(
      `gh pr view ${prNumber} --json statusCheckRollup --jq '.statusCheckRollup'`
    );
    const checks = JSON.parse(checksJson);
    
    for (const check of checks) {
      if (check.conclusion === 'FAILURE') {
        analysis.failedChecks.push(check.name);
        
        // Check for specific failure types that require manual intervention
        if (
          check.name.includes('security') ||
          check.name.includes('codeql') ||
          check.name.includes('credential')
        ) {
          analysis.isGenuineBlocker = true;
          analysis.blockerType = 'SECURITY_CHECK_FAILURE';
          analysis.reasons.push(`Critical security check failed: ${check.name}`);
        }
      }
    }
  } catch (error) {
    console.error('Failed to fetch checks:', error.message);
  }
  
  // Get PR labels
  try {
    const labelsJson = execCommand(
      `gh pr view ${prNumber} --json labels --jq '.labels[].name'`
    );
    const labels = labelsJson.split('\n').filter(Boolean);
    
    for (const label of labels) {
      if (
        label.includes('needs:product-decision') ||
        label.includes('needs:architecture-decision') ||
        label.includes('blocked')
      ) {
        analysis.isGenuineBlocker = true;
        analysis.blockerType = 'LABELED_BLOCKER';
        analysis.reasons.push(`PR has blocker label: ${label}`);
      }
    }
  } catch (error) {
    console.error('Failed to fetch labels:', error.message);
  }
  
  return analysis;
}

function execCommand(cmd) {
  return execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
}

main().catch((error) => {
  console.error('Analysis failed:', error);
  process.exit(1);
});
