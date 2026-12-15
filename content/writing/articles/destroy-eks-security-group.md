# Inspecting EKS Security Group Dependencies Before Deletion

A security group with no attached network interfaces is not necessarily unused or safe to delete. Resource detachment does not establish deletion safety: other security groups can reference it, and it can have additional VPC associations.

This article provides a read-only analyzer for those EC2-visible relationships. It reports observations for an operator to review; it does not decide whether the group is obsolete, authorize deletion, or change AWS resources.

## What the analyzer checks

- The caller account, target security-group owner, target group ID, and VPC ID.
- Network interfaces that currently list the target security group.
- IDs of security groups with inbound or outbound rules that reference the target group. The analyzer does not return the matching rule details, such as permissions, protocols, or port ranges.
- VPC associations reported for the target group.

The analyzer uses separate read calls. The output is not an atomic snapshot and may not immediately reflect a recent resource change. EC2 documents eventual consistency; re-run the analysis after recent changes have propagated and before a separately approved operation.

## Requirements

- Bash, AWS CLI v2 with `ec2 describe-security-group-vpc-associations`, and `jq`.
- Credentials for the intended account. Set `AWS_PROFILE` to the intended local profile or configure the default credentials. The analyzer calls `sts get-caller-identity` and compares the returned account with the explicit expected account. AWS does not require an IAM permission for `GetCallerIdentity`.
- Read permissions for `ec2:DescribeSecurityGroups`, `ec2:DescribeNetworkInterfaces`, and `ec2:DescribeSecurityGroupVpcAssociations`.

The Region is passed explicitly to the AWS CLI; the script does not maintain its own Region-name allowlist. If the selected Region cannot be used for these read calls, the analyzer stops with the CLI/API error.

## Read-only analyzer

Save as `sg-dependency-analyzer.sh`.

```bash
#!/usr/bin/env bash
set -Eeuo pipefail

EXPECTED_ACCOUNT=""
REGION=""
EXPECTED_VPC=""
GROUP_ID=""

usage() {
  cat <<'USAGE'
Usage:
  sg-dependency-analyzer.sh --expected-account ACCOUNT_ID --region REGION \
    --vpc-id VPC_ID --group-id SG_ID

This tool performs read-only discovery. It does not delete groups or change rules.
USAGE
}

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --expected-account) [[ $# -ge 2 ]] || fail 'missing value for --expected-account'; EXPECTED_ACCOUNT="$2"; shift 2 ;;
    --region) [[ $# -ge 2 ]] || fail 'missing value for --region'; REGION="$2"; shift 2 ;;
    --vpc-id) [[ $# -ge 2 ]] || fail 'missing value for --vpc-id'; EXPECTED_VPC="$2"; shift 2 ;;
    --group-id) [[ $# -ge 2 ]] || fail 'missing value for --group-id'; GROUP_ID="$2"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) usage >&2; fail "unknown argument: $1" ;;
  esac
done

[[ "$EXPECTED_ACCOUNT" =~ ^[0-9]{12}$ ]] || fail 'provide an explicit 12-digit --expected-account'
[[ -n "$REGION" ]] || fail 'provide an explicit --region; the AWS CLI/API will validate it'
[[ "$EXPECTED_VPC" =~ ^vpc-[0-9a-f]+$ ]] || fail 'provide an explicit --vpc-id'
[[ "$GROUP_ID" =~ ^sg-[0-9a-f]+$ ]] || fail 'provide one explicit --group-id'
command -v aws >/dev/null 2>&1 || fail 'aws CLI is required'
command -v jq >/dev/null 2>&1 || fail 'jq is required'

CALLER_ACCOUNT="$(aws sts get-caller-identity --query Account --output text --region "$REGION")"
[[ "$CALLER_ACCOUNT" == "$EXPECTED_ACCOUNT" ]] || fail 'caller account does not match --expected-account'

GROUP_JSON="$(aws ec2 describe-security-groups --group-ids "$GROUP_ID" --region "$REGION" --output json)"
[[ "$(jq '.SecurityGroups | length' <<<"$GROUP_JSON")" == 1 ]] || fail 'expected exactly one security group'
[[ "$(jq -r '.SecurityGroups[0].GroupId' <<<"$GROUP_JSON")" == "$GROUP_ID" ]] || fail 'returned group ID does not match target'
GROUP_NAME="$(jq -r '.SecurityGroups[0].GroupName' <<<"$GROUP_JSON")"
GROUP_OWNER="$(jq -r '.SecurityGroups[0].OwnerId' <<<"$GROUP_JSON")"
GROUP_VPC="$(jq -r '.SecurityGroups[0].VpcId' <<<"$GROUP_JSON")"
[[ "$GROUP_OWNER" == "$EXPECTED_ACCOUNT" ]] || fail 'target group owner does not match --expected-account'
[[ "$GROUP_VPC" == "$EXPECTED_VPC" ]] || fail 'target group VPC does not match --vpc-id'

ENI_JSON="$(aws ec2 describe-network-interfaces --filters "Name=group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
ENI_IDS="$(jq -r '[.NetworkInterfaces[]?.NetworkInterfaceId] | sort | join(", ")' <<<"$ENI_JSON")"
INGRESS_JSON="$(aws ec2 describe-security-groups --filters "Name=ip-permission.group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
INGRESS_REFS="$(jq -r '[.SecurityGroups[]?.GroupId] | unique | sort | join(", ")' <<<"$INGRESS_JSON")"
EGRESS_JSON="$(aws ec2 describe-security-groups --filters "Name=egress.ip-permission.group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
EGRESS_REFS="$(jq -r '[.SecurityGroups[]?.GroupId] | unique | sort | join(", ")' <<<"$EGRESS_JSON")"
ASSOCIATIONS_JSON="$(aws ec2 describe-security-group-vpc-associations --filters "Name=group-id,Values=$GROUP_ID" --region "$REGION" --output json)"
VPC_ASSOCIATIONS="$(jq -r '[.SecurityGroupVpcAssociations[]? | select(.State != "disassociated") | "\(.VpcId) [\(.State)]"] | sort | join(", ")' <<<"$ASSOCIATIONS_JSON")"

printf 'Security Group Dependency Analysis (read-only)\n'
printf '  Account: %s\n  Region: %s\n  VPC: %s\n  Security group: %s (%s)\n' \
  "$CALLER_ACCOUNT" "$REGION" "$GROUP_VPC" "$GROUP_ID" "$GROUP_NAME"
printf '  ENIs associated with this Security Group: %s\n' "${ENI_IDS:-none reported}"
printf '  Inbound security-group references: %s\n' "${INGRESS_REFS:-none reported}"
printf '  Outbound security-group references: %s\n' "${EGRESS_REFS:-none reported}"
printf '  VPC associations: %s\n' "${VPC_ASSOCIATIONS:-none reported}"
printf '\nNo AWS resources or security-group rules were changed.\n'
printf 'Queries cover STS caller identity and EC2 relationships only; no EKS dependency graph is built.\n'
printf 'This report is not deletion approval or proof that no external/IaC reference exists.\n'
printf 'The queries are separate observations, not an atomic snapshot. Recheck before any separately approved change.\n'
```

## Run the analysis

Set the environment variables to the intended scope before running the analyzer; this command does not prefill account or resource identifiers.

```bash
./sg-dependency-analyzer.sh \
  --expected-account "$EXPECTED_ACCOUNT" \
  --region "$AWS_REGION" \
  --vpc-id "$VPC_ID" \
  --group-id "$SECURITY_GROUP_ID"
```

The output lists the target and any relationships returned by the queries. A result of `none reported` means only that these calls returned no matching relationship at their respective query times.

## What this report does not establish

The analyzer uses STS only to check caller identity and EC2 describe APIs for the relationships listed above. It does not map a Security Group to an EKS cluster or managed EKS resource, and it does not construct a complete EKS dependency graph. It also does not inspect infrastructure-as-code, launch templates, deployment systems, external inventories, planned future use, or resource ownership beyond the account and group fields returned by EC2. It cannot certify that deletion is safe. The operator must check the owning team and resource lifecycle before making any separately approved change.

AWS documents that `DeleteSecurityGroup` can return `DependencyViolation` when a group is attached to an instance or network interface, referenced by another security group in the same VPC, or has a VPC association. This API behavior explains why a zero-ENI result alone is insufficient; it does not make a dependency report a deletion approval.

## References

- [Amazon EC2 `DeleteSecurityGroup` API](https://docs.aws.amazon.com/AWSEC2/latest/APIReference/API_DeleteSecurityGroup.html)
- [AWS CLI `describe-security-groups` filters](https://docs.aws.amazon.com/cli/latest/reference/ec2/describe-security-groups.html)
- [AWS CLI `describe-security-group-vpc-associations`](https://docs.aws.amazon.com/cli/latest/reference/ec2/describe-security-group-vpc-associations.html)
- [Eventual consistency in the Amazon EC2 API](https://docs.aws.amazon.com/ec2/latest/devguide/eventual-consistency.html)
