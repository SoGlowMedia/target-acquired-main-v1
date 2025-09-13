-- Fix security warning by removing security_barrier property
ALTER VIEW v_concept_mastery SET (security_barrier = false);