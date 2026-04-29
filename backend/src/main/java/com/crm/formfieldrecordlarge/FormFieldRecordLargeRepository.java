package com.crm.formfieldrecordlarge;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FormFieldRecordLargeRepository extends JpaRepository<FormFieldRecordLarge, Long> {
    List<FormFieldRecordLarge> findAllByFormRecordId(Long formRecordId);
}
