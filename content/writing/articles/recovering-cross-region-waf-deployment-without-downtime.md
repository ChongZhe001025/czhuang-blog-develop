# Preserving Provider–Consumer Dependencies During a Cross-Region WAF Migration

When one stack publishes a value that another stack consumes, retire the old value only after every consumer has moved away from it. This producer–consumer ordering is relevant during a Web ACL migration, but the exact reference mechanism must be identified from the deployed templates.

This article describes documented CloudFormation behavior and a general migration sequence. It does not reconstruct a specific historical cross-Region deployment or claim a particular CDK mechanism; the original templates and CDK version were not available for verification.

## What native CloudFormation exports guarantee

A native CloudFormation `Export` and `Fn::ImportValue` reference must be in the same AWS account and Region. While a native export is imported, CloudFormation prevents the exporting stack from changing or removing it. A cross-Region WAF integration therefore cannot be assumed to use a native cross-Region import. Inspect the deployed templates and identify the actual dependency before applying the native export behavior to a particular incident.

## A dependency-ordered migration

1. **Map the current relationship.** Identify the stack that publishes the Web ACL reference, the stack that consumes it, and the Region of each stack. Inspect the deployed stack templates and any generated resources that carry the value.
2. **Create the replacement while retaining the old value.** Review the producer change so it introduces the replacement without removing an output still used by a consumer.
3. **Update the consumer.** Change the consumer to use the replacement through the mechanism actually present in the templates. Deploy the consumer transition while the old value remains available.
4. **Verify the consumer change.** Inspect the deployed consumer template and Web ACL association. For a native same-Region export, use CloudFormation's import listing to confirm the old export has no remaining imports. For another mechanism, inspect its corresponding deployed resources.
5. **Remove the old value last.** Once the consumer dependency is removed and verified, update the producer to retire the old output. Review the final change set for unintended WAF association changes.

If a stack is in a failed rollback state, inspect the exact deployed template and failed resource before choosing a recovery procedure. A resource-skip command from another stack or CDK version is not a general recovery plan.

## Verification and limits

Confirm that the provider and consumer stacks reach their expected stable states, the consumer points to the intended Web ACL, and no native import or generated dependency still reads the retired value. A CloudFront configuration or deployment status confirms configuration state; it does not alone prove end-to-end availability.

The available source material does not include independent uptime, latency, or error-rate evidence. This article makes no zero-downtime claim. It also does not identify the mechanism used by any particular cross-Region deployment; that requires its deployed templates and version information.

## References

- [CloudFormation `Fn::ImportValue`](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/intrinsic-function-reference-importvalue.html)
- [CloudFormation `ListImports`](https://docs.aws.amazon.com/AWSCloudFormation/latest/APIReference/API_ListImports.html)
