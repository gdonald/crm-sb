package com.crm.formfieldlargerecord;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FormFieldLargeRecordRepository extends JpaRepository<FormFieldLargeRecord, Long> {
    List<FormFieldLargeRecord> findAllByFormRecordId(Long formRecordId);
}
